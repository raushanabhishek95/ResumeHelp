import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Fallback handler: if Supabase OAuth redirects back to the Site URL ("/")
  // with ?code=... or ?error=..., forward it cleanly to /auth/callback.
  if (
    pathname === "/" &&
    (searchParams.has("code") || searchParams.has("error"))
  ) {
    const callbackUrl = request.nextUrl.clone();
    callbackUrl.pathname = "/auth/callback";
    if (!callbackUrl.searchParams.has("next")) {
      callbackUrl.searchParams.set("next", "/free-resume-check");
    }
    return NextResponse.redirect(callbackUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/"],
};
