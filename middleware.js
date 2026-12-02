import { NextResponse } from "next/server";
import { PATHNAME_HEADER, PROTECTED_PREFIXES, SESSION_COOKIE_NAME } from "@/lib/auth/constants";

/**
 * Optimistic edge check: requests for protected pages without a session
 * cookie are redirected to /login before rendering. This is a UX layer only —
 * every protected layout, page, server action and API route validates the
 * session and permissions against the database itself, so a bypass of this
 * middleware grants nothing.
 */
export function middleware(request) {
  const { pathname, search } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (isProtected && !request.cookies.get(SESSION_COOKIE_NAME)?.value) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(url);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(PATHNAME_HEADER, `${pathname}${search}`);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  if (isProtected) response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.svg|api/).*)"],
};
