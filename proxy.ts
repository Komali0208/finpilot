import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth/tokens";

/**
 * Optimistic route protection: no session cookie means straight to /login.
 * The real check (token hash looked up in PostgreSQL) happens in the
 * dashboard layout and in every route handler.
 */
export function proxy(request: NextRequest) {
  if (!request.cookies.has(SESSION_COOKIE)) {
    const url = new URL("/login", request.url);
    const next = request.nextUrl.pathname + request.nextUrl.search;
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/overview/:path*", "/transactions/:path*", "/analytics/:path*", "/accounts/:path*", "/categories/:path*", "/settings/:path*"],
};
