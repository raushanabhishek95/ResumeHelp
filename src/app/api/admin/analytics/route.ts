import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getRazorpayDiagnostics } from "@/lib/razorpay";
import { getSupabaseAdmin, RESUMES_BUCKET } from "@/lib/supabase/admin";

export const runtime = "nodejs";

const FREE_CHECK_DAILY_LIMIT = 2;

function getIstDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

interface GoogleAccountUsageRow {
  id: string;
  email: string;
  fullName: string | null;
  usedToday: number;
  remainingToday: number;
  limit: number;
  quotaDate: string;
  lastSignInAt: string | null;
  createdAt: string;
}

async function listBucketPaths(prefix: string): Promise<Set<string>> {
  const existing = new Set<string>();
  const supabaseAdmin = getSupabaseAdmin();

  const { data: folders, error } = await supabaseAdmin.storage
    .from(RESUMES_BUCKET)
    .list(prefix, { limit: 100 });

  if (error || !folders) {
    return existing;
  }

  for (const item of folders) {
    if (!item.name) continue;
    // Direct file or year directory
    if (item.id) {
      existing.add(`${prefix}/${item.name}`);
    } else {
      const subPrefix = `${prefix}/${item.name}`;
      const { data: files } = await supabaseAdmin.storage
        .from(RESUMES_BUCKET)
        .list(subPrefix, { limit: 1000 });
      for (const f of files ?? []) {
        if (f.name) {
          existing.add(`${subPrefix}/${f.name}`);
        }
      }
    }
  }

  return existing;
}

export async function GET() {
  const session = await getAdminSession();
  if (!session.authorized) {
    const status = session.reason === "forbidden" ? 403 : 401;
    return NextResponse.json({ error: "Unauthorized" }, { status });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const todayKey = getIstDateKey();

    // Load Google-authenticated users & their daily free-check quota snapshots
    const googleAccounts: GoogleAccountUsageRow[] = [];
    let page = 1;
    const maxPages = 5;

    while (page <= maxPages) {
      const { data, error } = await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: 200,
      });
      if (error || !data?.users?.length) break;

      for (const user of data.users) {
        const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
        const provider = appMeta.provider;
        const providers = Array.isArray(appMeta.providers)
          ? appMeta.providers
          : [];
        const hasGoogle =
          provider === "google" ||
          providers.includes("google") ||
          (Array.isArray(user.identities) &&
            user.identities.some((id) => id.provider === "google"));

        if (!hasGoogle || !user.email) continue;

        const rawUsage = appMeta.free_check_usage as
          | { date?: unknown; count?: unknown }
          | undefined;

        let usedToday = 0;
        let quotaDate = todayKey;

        if (rawUsage && typeof rawUsage === "object") {
          if (rawUsage.date === todayKey && typeof rawUsage.count === "number") {
            usedToday = Math.max(0, Math.floor(rawUsage.count));
          } else if (typeof rawUsage.date === "string") {
            quotaDate = rawUsage.date;
          }
        }

        const fullNameRaw =
          user.user_metadata?.full_name ?? user.user_metadata?.name ?? null;

        googleAccounts.push({
          id: user.id,
          email: user.email.trim().toLowerCase(),
          fullName: typeof fullNameRaw === "string" ? fullNameRaw.trim() : null,
          usedToday,
          remainingToday: Math.max(0, FREE_CHECK_DAILY_LIMIT - usedToday),
          limit: FREE_CHECK_DAILY_LIMIT,
          quotaDate,
          lastSignInAt: user.last_sign_in_at ?? null,
          createdAt: user.created_at,
        });
      }

      if (data.users.length < 200) break;
      page += 1;
    }

    const [orderPaths, checkPaths] = await Promise.all([
      listBucketPaths("orders"),
      listBucketPaths("free-checks"),
    ]);

    const storedPaths = Array.from(new Set([...orderPaths, ...checkPaths]));

    const allowlistCount = (process.env.ADMIN_EMAIL ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean).length;

    const rzpDiag = getRazorpayDiagnostics();

    return NextResponse.json({
      todayIst: todayKey,
      dailyLimit: FREE_CHECK_DAILY_LIMIT,
      googleAccounts,
      storedPaths,
      systemHealth: {
        razorpayMode: rzpDiag.startsWithRzpLive
          ? "live"
          : rzpDiag.startsWithRzpTest
          ? "test"
          : "missing",
        razorpayServerConfigured: rzpDiag.hasKeyId && rzpDiag.hasKeySecret,
        razorpayKeysMatch: rzpDiag.publicAndServerKeyMatch,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        supabaseConfigured: Boolean(
          process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
            process.env.SUPABASE_SECRET_KEY?.trim()
        ),
        resumesBucketPrivate: true,
        adminAllowlistCount: allowlistCount,
      },
    });
  } catch (err) {
    console.error("Admin analytics load error:", err);
    return NextResponse.json(
      { error: "Could not load analytics snapshot." },
      { status: 500 }
    );
  }
}
