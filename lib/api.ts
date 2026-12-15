import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth/session";
import { AppError, toAppError } from "@/lib/errors";

type Handler<P> = (req: NextRequest, ctx: { params: Promise<P>; user: CurrentUser }) => Promise<Response>;

export function jsonError(error: AppError) {
  return NextResponse.json({ error: error.message, fieldErrors: error.fieldErrors }, { status: error.status });
}

/**
 * Rejects cross-site state-changing requests. Session cookies are SameSite=Lax
 * already; checking Origin as well closes the remaining gaps.
 */
export function assertSameOrigin(req: NextRequest) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // same-origin fetches from older browsers may omit it
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origin).host !== host) throw new AppError(403, "Cross-site request blocked.");
}

/** Wraps an authenticated route handler: auth, origin check and error mapping. */
export function authed<P = Record<string, never>>(handler: Handler<P>) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    try {
      assertSameOrigin(req);
      const user = await getCurrentUser();
      if (!user) return jsonError(new AppError(401, "Please sign in."));
      return await handler(req, { params: ctx.params, user });
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status >= 500) console.error(error);
      return jsonError(appError);
    }
  };
}

/** Wraps a public route handler (login, register) with origin check and error mapping. */
export function publicRoute(handler: (req: NextRequest) => Promise<Response>) {
  return async (req: NextRequest) => {
    try {
      assertSameOrigin(req);
      return await handler(req);
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status >= 500) console.error(error);
      return jsonError(appError);
    }
  };
}

export async function readJson(req: NextRequest): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "Request body must be JSON.");
  }
}

export function searchParamsObject(req: NextRequest): Record<string, string> {
  return Object.fromEntries(req.nextUrl.searchParams.entries());
}
