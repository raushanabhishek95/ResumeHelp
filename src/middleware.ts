import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const CANONICAL_HOST = "resumehelp.in";

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  const host = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(":")[0]
    .toLowerCase();

  // In Vercel production, keep users on resumehelp.in instead of any *.vercel.app alias
  if (
    process.env.VERCEL_ENV === "production" &&
    host.endsWith(".vercel.app")
  ) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.protocol = "https";
    redirectUrl.host = CANONICAL_HOST;
    redirectUrl.port = "";
    if (
      pathname === "/" &&
      (searchParams.has("code") || searchParams.has("error"))
    ) {
      redirectUrl.pathname = "/auth/callback";
    }
    return NextResponse.redirect(redirectUrl);
  }

  // Fallback handler: if Supabase OAuth redirects back to the Site URL ("/")
  // with ?code=... or ?error=..., forward it cleanly to /auth/callback.
  if (
    pathname === "/" &&
    (searchParams.has("code") || searchParams.has("error"))
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    if (!callbackUrl.searchParams.has("next")) {
      const cookieNext = request.cookies.get("rh_auth_next")?.value;
      callbackUrl.searchParams.set(
        "next",
        cookieNext && cookieNext.startsWith("/") && !cookieNext.startsWith("//")
          ? cookieNext
          : "/free-resume-check"
      );
    }
    return NextResponse.redirect(callbackUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|favicon.ico).*)"],
};
