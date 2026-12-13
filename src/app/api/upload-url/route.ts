import { NextResponse } from "next/server";
import {
  ALL_ALLOWED_MIMES,
  getFileExtension,
  resolveMimeType,
  sanitizeFileName,
} from "@/lib/file-validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getFreeCheckServerAuth } from "@/lib/free-check-auth";
import { getSupabaseAdmin, RESUMES_BUCKET } from "@/lib/supabase/admin";
import { uploadUrlRequestSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const limitResult = checkRateLimit(`upload-url:${ip}`, 15, 10 * 60 * 1000);
  if (!limitResult.allowed) {
    return NextResponse.json(
      { error: "Too many upload attempts. Please wait a few minutes and try again." },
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
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const parsed = uploadUrlRequestSchema.safeParse(body);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? "Invalid file details.";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const { flow, fileName, fileType, fileSize } = parsed.data;
  if (flow === "free-check") {
    const authStatus = await getFreeCheckServerAuth();
    if (authStatus.status === "unauthenticated") {
      return NextResponse.json(
        { error: "Please sign in with your Google account to upload your resume." },
        { status: 401 }
      );
    }
    if (authStatus.status === "wrong_provider") {
      return NextResponse.json(
        { error: "Please sign in with a Google account to use the Free Resume Check." },
        { status: 403 }
      );
    }
    if (authStatus.usage.remainingToday <= 0) {
      return NextResponse.json(
        {
          error:
            "Daily free limit reached (2 of 2 checks used today for this Google account). Please try again tomorrow or choose a paid plan.",
        },
        { status: 429 }
      );
    }
  }

  const ext =
    flow === "free-check"
      ? getFileExtension(fileName, [".pdf", ".docx"])
      : getFileExtension(fileName);
  if (!ext) {
    return NextResponse.json(
      {
        error:
          flow === "free-check"
            ? "Only PDF and DOCX files are allowed for the free resume check."
            : "Only PDF, DOC, and DOCX files are allowed.",
      },
      { status: 400 }
    );
  }

  if (fileType && !ALL_ALLOWED_MIMES.has(fileType.toLowerCase())) {
    return NextResponse.json(
      {
        error:
          flow === "free-check"
            ? "Unsupported file format. Please upload a PDF or DOCX resume."
            : "Unsupported file format. Please upload a PDF, DOC, or DOCX resume.",
      },
      { status: 400 }
    );
  }

  const folder = flow === "order" ? "orders" : "free-checks";
  const year = new Date().getUTCFullYear();
  const safeName = sanitizeFileName(fileName);
  const storagePath = `${folder}/${year}/${crypto.randomUUID()}-${safeName}`;
  const mimeType = resolveMimeType(fileName, fileType);

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin.storage
      .from(RESUMES_BUCKET)
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      console.error("Failed to create signed upload URL:", error);
      return NextResponse.json(
        { error: "Could not initialize resume upload. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      path: storagePath,
      signedUrl: data.signedUrl,
      token: data.token,
      mimeType,
      fileSize,
    });
  } catch (err) {
    console.error("Upload URL error:", err);
    return NextResponse.json(
      { error: "Server upload service is not configured yet." },
      { status: 500 }
    );
  }
}
