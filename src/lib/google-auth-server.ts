import "server-only";
import { isGoogleAuthenticatedUser } from "./google-auth";
import { getSupabaseAdmin } from "./supabase/admin";
import { createSupabaseServerClient } from "./supabase/server";

export type GoogleServerAuth =
  | {
      status: "unauthenticated";
      email: null;
      fullName: null;
    }
  | {
      status: "wrong_provider";
      email: string | null;
      fullName: null;
    }
  | {
      status: "authenticated";
      userId: string;
      email: string;
      fullName: string;
      appMetadata: Record<string, unknown>;
    };

export async function getAuthoritativeGoogleUser(): Promise<GoogleServerAuth> {
  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user?.email) {
      return { status: "unauthenticated", email: null, fullName: null };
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
      };
    }

    const fullNameRaw =
      authoritativeUser.user_metadata?.full_name ??
      authoritativeUser.user_metadata?.name ??
      "";

    return {
      status: "authenticated",
      userId: authoritativeUser.id,
      email: (authoritativeUser.email ?? "").trim().toLowerCase(),
      fullName: typeof fullNameRaw === "string" ? fullNameRaw.trim() : "",
      appMetadata: (authoritativeUser.app_metadata ?? {}) as Record<
        string,
        unknown
      >,
    };
  } catch {
    return { status: "unauthenticated", email: null, fullName: null };
  }
}
