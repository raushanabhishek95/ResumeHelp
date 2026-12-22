import { createBrowserClient } from "@supabase/ssr";

export function createSupabaseBrowserClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    throw new Error(
      "Supabase browser client is not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY."
    );
  }

  return createBrowserClient(supabaseUrl, publishableKey);
}

function sanitizeNextPath(nextPath: string): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return "/free-resume-check";
  }
  return nextPath;
}

export async function signInWithGoogleOAuth(nextPath = "/free-resume-check") {
  const supabase = createSupabaseBrowserClient();
  const safeNext = sanitizeNextPath(nextPath);

  try {
    const secureAttr = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `rh_auth_next=${encodeURIComponent(safeNext)}; Path=/; Max-Age=600; SameSite=Lax${secureAttr}`;
  } catch {
    // Fallback cleanly if cookies are restricted
  }

  return supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      queryParams: {
        prompt: "select_account",
      },
    },
  });
}
