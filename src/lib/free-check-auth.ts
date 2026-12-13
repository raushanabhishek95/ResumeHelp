import "server-only";
import type { User } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase/admin";
import { createSupabaseServerClient } from "./supabase/server";

const FREE_CHECK_DAILY_LIMIT = 2;

export interface DailyUsageSnapshot {
  date: string;
  usedToday: number;
  remainingToday: number;
  limit: number;
}

export interface FreeCheckAuthSummary {
  status: "unauthenticated" | "wrong_provider" | "authenticated";
  email: string | null;
  fullName: string | null;
  usage: DailyUsageSnapshot;
}

type FreeCheckServerAuth =
  | {
      status: "unauthenticated";
      email: null;
      fullName: null;
      usage: DailyUsageSnapshot;
    }
  | {
      status: "wrong_provider";
      email: string | null;
      fullName: null;
      usage: DailyUsageSnapshot;
    }
  | {
      status: "authenticated";
      userId: string;
      email: string;
      fullName: string;
      appMetadata: Record<string, unknown>;
      usage: DailyUsageSnapshot;
    };

function getIstDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function isGoogleAuthenticatedUser(user: User): boolean {
  const appMeta = (user.app_metadata ?? {}) as Record<string, unknown>;
  const provider = appMeta.provider;
  const providers = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  const hasGoogleIdentity = Array.isArray(user.identities)
    ? user.identities.some((identity) => identity.provider === "google")
    : false;

  return (
    provider === "google" ||
    providers.includes("google") ||
    hasGoogleIdentity
  );
}

function getDailyUsageSnapshot(
  appMetadata: Record<string, unknown> | undefined,
  dateKey = getIstDateKey()
): DailyUsageSnapshot {
  const rawUsage = appMetadata?.free_check_usage;
  let usedToday = 0;

  if (rawUsage && typeof rawUsage === "object" && !Array.isArray(rawUsage)) {
    const record = rawUsage as { date?: unknown; count?: unknown };
    if (record.date === dateKey && typeof record.count === "number") {
      usedToday = Math.max(0, Math.floor(record.count));
    }
  }

  return {
    date: dateKey,
    usedToday,
    remainingToday: Math.max(0, FREE_CHECK_DAILY_LIMIT - usedToday),
    limit: FREE_CHECK_DAILY_LIMIT,
  };
}

export async function getFreeCheckServerAuth(): Promise<FreeCheckServerAuth> {
  const todayKey = getIstDateKey();
  const emptyUsage: DailyUsageSnapshot = {
    date: todayKey,
    usedToday: 0,
    remainingToday: FREE_CHECK_DAILY_LIMIT,
    limit: FREE_CHECK_DAILY_LIMIT,
  };

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user?.email) {
      return {
        status: "unauthenticated",
        email: null,
        fullName: null,
        usage: emptyUsage,
      };
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: adminUserData } = await supabaseAdmin.auth.admin.getUserById(
      user.id
    );
    const authoritativeUser = adminUserData?.user ?? user;

    if (!isGoogleAuthenticatedUser(authoritativeUser)) {
      return {
        status: "wrong_provider",
        email: authoritativeUser.email ?? user.email ?? null,
        fullName: null,
        usage: emptyUsage,
      };
    }

    const appMetadata = (authoritativeUser.app_metadata ?? {}) as Record<
      string,
      unknown
    >;
    const usage = getDailyUsageSnapshot(appMetadata, todayKey);
    const fullNameRaw =
      authoritativeUser.user_metadata?.full_name ??
      authoritativeUser.user_metadata?.name ??
      "";

    return {
      status: "authenticated",
      userId: authoritativeUser.id,
      email: (authoritativeUser.email ?? "").trim().toLowerCase(),
      fullName: typeof fullNameRaw === "string" ? fullNameRaw.trim() : "",
      appMetadata,
      usage,
    };
  } catch {
    return {
      status: "unauthenticated",
      email: null,
      fullName: null,
      usage: emptyUsage,
    };
  }
}

export function toClientAuthSummary(
  serverAuth: FreeCheckServerAuth
): FreeCheckAuthSummary {
  return {
    status: serverAuth.status,
    email: serverAuth.email,
    fullName: serverAuth.fullName,
    usage: serverAuth.usage,
  };
}

export async function reserveFreeCheckSlot(
  userId: string,
  appMetadata: Record<string, unknown>,
  dateKey = getIstDateKey()
): Promise<{
  nextAppMetadata: Record<string, unknown>;
  usage: DailyUsageSnapshot;
}> {
  const current = getDailyUsageSnapshot(appMetadata, dateKey);
  const nextCount = current.usedToday + 1;
  const nextAppMetadata: Record<string, unknown> = {
    ...appMetadata,
    free_check_usage: {
      date: dateKey,
      count: nextCount,
    },
  };

  const supabaseAdmin = getSupabaseAdmin();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    app_metadata: nextAppMetadata,
  });

  if (error) {
    throw new Error("Could not update your daily check quota.");
  }

  return {
    nextAppMetadata,
    usage: {
      date: dateKey,
      usedToday: nextCount,
      remainingToday: Math.max(0, FREE_CHECK_DAILY_LIMIT - nextCount),
      limit: FREE_CHECK_DAILY_LIMIT,
    },
  };
}

export async function releaseFreeCheckSlot(
  userId: string,
  dateKey: string
): Promise<void> {
  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: userData } = await supabaseAdmin.auth.admin.getUserById(
      userId
    );
    const latestMeta = (userData?.user?.app_metadata ?? {}) as Record<
      string,
      unknown
    >;
    const current = getDailyUsageSnapshot(latestMeta, dateKey);
    const rolledBackCount = Math.max(0, current.usedToday - 1);

    await supabaseAdmin.auth.admin.updateUserById(userId, {
      app_metadata: {
        ...latestMeta,
        free_check_usage: {
          date: dateKey,
          count: rolledBackCount,
        },
      },
    });
  } catch (err) {
    console.error("Failed to roll back free check slot:", err);
  }
}
