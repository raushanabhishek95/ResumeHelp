import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { resolveMimeType } from "@/lib/file-validation";
import {
  getFreeCheckServerAuth,
  releaseFreeCheckSlot,
  reserveFreeCheckSlot,
} from "@/lib/free-check-auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import {
  analyzeResumeWithGemini,
  GeminiConfigError,
  GeminiRateLimitError,
  InvalidResumeContentError,
} from "@/lib/resume-analysis";
import type { ResumeAnalysisReport } from "@/lib/resume-analysis-types";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  deleteUploadedResume,
  verifyAndDownloadResume,
} from "@/lib/supabase/storage-server";
import { freeCheckSchema } from "@/lib/validation";

export const runtime = "nodejs";

interface CachedReport {
  report: ResumeAnalysisReport;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 40;
const recentAnalyses = new Map<string, CachedReport>();
const inFlightIps = new Set<string>();
const inFlightUsers = new Set<string>();

function getCachedReport(key: string): ResumeAnalysisReport | null {
  const now = Date.now();
  if (recentAnalyses.size > MAX_CACHE_ENTRIES) {
    for (const [entryKey, entry] of recentAnalyses) {
      if (entry.expiresAt <= now) {
        recentAnalyses.delete(entryKey);
      }
    }
  }
  const hit = recentAnalyses.get(key);
  if (!hit || hit.expiresAt <= now) {
    recentAnalyses.delete(key);
    return null;
  }
  return hit.report;
}

function setCachedReport(key: string, report: ResumeAnalysisReport): void {
  if (recentAnalyses.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = recentAnalyses.keys().next().value;
    if (oldestKey) recentAnalyses.delete(oldestKey);
  }
  recentAnalyses.set(key, {
    report,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

export async function POST(request: Request) {
  const serverAuth = await getFreeCheckServerAuth();
  if (serverAuth.status === "unauthenticated") {
    return NextResponse.json(
      { error: "Please sign in with your Google account to proceed." },
      { status: 401 }
    );
  }
  if (serverAuth.status === "wrong_provider") {
    return NextResponse.json(
      { error: "Please sign in with a Google account to use the Free Resume Check." },
      { status: 403 }
    );
  }

  if (inFlightUsers.has(serverAuth.userId)) {
    return NextResponse.json(
      {
        error:
          "Your resume is already being analysed. Please wait for the current check to finish.",
      },
      { status: 429 }
    );
  }

  if (serverAuth.usage.remainingToday <= 0) {
    return NextResponse.json(
      {
        error:
          "Daily free limit reached (2 of 2 checks used today for this Google account). Please try again tomorrow or choose Student Standard / Premium.",
        dailyUsage: serverAuth.usage,
      },
      { status: 429 }
    );
  }

  const ip = getClientIp(request);

  if (inFlightIps.has(ip)) {
    return NextResponse.json(
      {
        error:
          "Your resume is already being analysed. Please wait for the current check to finish.",
      },
      { status: 429 }
    );
  }

  const limitResult = checkRateLimit(`ai-free-check:${ip}`, 8, 15 * 60 * 1000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many resume checks from this connection. Please wait a few minutes and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limitResult.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = freeCheckSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Please check your form details.",
        issues: parsed.error.issues,
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  inFlightIps.add(ip);
  inFlightUsers.add(serverAuth.userId);
  let reservedDateKey: string | null = null;

  try {
    const fileCheck = await verifyAndDownloadResume(
      data.resume_file_path,
      "free-checks/",
      [".pdf", ".docx"]
    );
    if (!fileCheck.ok) {
      return NextResponse.json({ error: fileCheck.error }, { status: 400 });
    }

    if (fileCheck.extension !== ".pdf" && fileCheck.extension !== ".docx") {
      await deleteUploadedResume(data.resume_file_path);
      return NextResponse.json(
        {
          error:
            "Only PDF and DOCX files are supported for the instant AI resume check.",
        },
        { status: 400 }
      );
    }

    const reserved = await reserveFreeCheckSlot(
      serverAuth.userId,
      serverAuth.appMetadata
    );
    reservedDateKey = reserved.usage.date;

    const fileHash = crypto
      .createHash("sha256")
      .update(fileCheck.buffer)
      .digest("hex");
    const cacheKey = `${fileHash}:${data.target_job_role.toLowerCase()}`;

    let report = getCachedReport(cacheKey);
    if (!report) {
      report = await analyzeResumeWithGemini({
        fileBuffer: fileCheck.buffer,
        fileName: data.resume_original_name,
        extension: fileCheck.extension,
        targetRole: data.target_job_role,
      });
      setCachedReport(cacheKey, report);
    } else {
      report = {
        ...report,
        fileName: data.resume_original_name,
        assessedTargetRole: data.target_job_role,
        analysedAt: new Date().toISOString(),
      };
    }

    const supabaseAdmin = getSupabaseAdmin();
    const mimeType = resolveMimeType(
      data.resume_original_name,
      data.resume_mime_type
    );

    const { data: inserted, error: insertError } = await supabaseAdmin
      .from("free_resume_checks")
      .insert({
        full_name: data.full_name,
        email: data.email,
        whatsapp_number: data.whatsapp_number,
        target_job_role: data.target_job_role,
        additional_notes: data.additional_notes || null,
        resume_file_path: data.resume_file_path,
        resume_original_name: data.resume_original_name,
        resume_mime_type: mimeType,
        resume_size_bytes: fileCheck.sizeBytes,
        information_consent: true,
        privacy_consent: true,
        feedback_status: "new",
        admin_notes: `AI Score: ${report.overallScore}/100 (${report.rating}) | Google: ${serverAuth.email}`,
      })
      .select("id, feedback_status, created_at")
      .single();

    if (insertError || !inserted) {
      console.error("Failed to insert free resume check:", insertError);
      await releaseFreeCheckSlot(serverAuth.userId, reservedDateKey);
      reservedDateKey = null;
      await deleteUploadedResume(data.resume_file_path);
      return NextResponse.json(
        { error: "Could not save your request. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        id: inserted.id,
        feedback_status: inserted.feedback_status,
        created_at: inserted.created_at,
        report,
        dailyUsage: reserved.usage,
      },
      { status: 200 }
    );
  } catch (err) {
    if (reservedDateKey) {
      await releaseFreeCheckSlot(serverAuth.userId, reservedDateKey);
    }
    await deleteUploadedResume(data.resume_file_path);

    if (err instanceof GeminiConfigError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    if (err instanceof InvalidResumeContentError) {
      return NextResponse.json({ error: err.message }, { status: 422 });
    }
    if (err instanceof GeminiRateLimitError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }

    console.error("AI resume analysis failed:", err);
    return NextResponse.json(
      {
        error:
          "We could not complete the AI analysis right now. Please try again in a moment.",
      },
      { status: 502 }
    );
  } finally {
    inFlightIps.delete(ip);
    inFlightUsers.delete(serverAuth.userId);
  }
}
