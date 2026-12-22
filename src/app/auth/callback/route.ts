import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

function getSafeRedirectPath(rawNext: string | null | undefined): string {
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

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextPath = getSafeRedirectPath(
    requestUrl.searchParams.get("next") ??
      request.cookies.get("rh_auth_next")?.value
  );
  const oauthError = requestUrl.searchParams.get("error");
  const redirectBase = getRedirectBase(request, requestUrl.origin);

  const buildErrorRedirect = (reason: string) => {
    const target = new URL(nextPath, redirectBase);
    target.searchParams.set("auth_error", reason);
    const res = NextResponse.redirect(target);
    res.cookies.set("rh_auth_next", "", { path: "/", maxAge: 0 });
    return res;
  };

  if (oauthError) {
    return buildErrorRedirect("google_cancelled");
  }

  if (!code) {
    return buildErrorRedirect("missing_code");
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !publishableKey) {
    return buildErrorRedirect("callback_error");
  }

  const successResponse = NextResponse.redirect(new URL(nextPath, redirectBase));
  successResponse.cookies.set("rh_auth_next", "", { path: "/", maxAge: 0 });

  try {
    const supabase = createServerClient(supabaseUrl, publishableKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options?: Parameters<typeof successResponse.cookies.set>[2];
          }>
        ) {
          cookiesToSet.forEach(({ name, value, options }) => {
            successResponse.cookies.set(name, value, options);
          });
        },
      },
    });

    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      // If a single-use PKCE code arrived twice after the first request already
      // established the session cookie, proceed cleanly without an error banner.
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        return successResponse;
      }

      console.error("OAuth code exchange failed:", error.message);
      return buildErrorRedirect("exchange_failed");
    }

    return successResponse;
  } catch (err) {
    console.error("Auth callback error:", err);
    return buildErrorRedirect("callback_error");
  }
}
