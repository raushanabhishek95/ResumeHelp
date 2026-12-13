import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function getSafeRedirectPath(rawNext: string | null): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/free-resume-check";
  }
  return rawNext;
}

function getRedirectBase(request: Request, fallbackOrigin: string): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (!forwardedHost) {
    return fallbackOrigin;
  }

  const forwardedProto =
    request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  return `${forwardedProto}://${forwardedHost}`;
}

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = getSafeRedirectPath(requestUrl.searchParams.get("next"));
  const oauthError = requestUrl.searchParams.get("error");
  const redirectBase = getRedirectBase(request, requestUrl.origin);

  if (oauthError) {
    const target = new URL(nextPath, redirectBase);
    target.searchParams.set("auth_error", "google_cancelled");
    return NextResponse.redirect(target);
  }

  if (!code) {
    const target = new URL(nextPath, redirectBase);
    target.searchParams.set("auth_error", "missing_code");
    return NextResponse.redirect(target);
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      console.error("OAuth code exchange failed:", error.message);
      const target = new URL(nextPath, redirectBase);
      target.searchParams.set("auth_error", "exchange_failed");
      return NextResponse.redirect(target);
    }

    return NextResponse.redirect(new URL(nextPath, redirectBase));
  } catch (err) {
    console.error("Auth callback error:", err);
    const target = new URL(nextPath, redirectBase);
    target.searchParams.set("auth_error", "callback_error");
    return NextResponse.redirect(target);
  }
}
