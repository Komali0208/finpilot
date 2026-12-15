import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma, withUser } from "@/lib/database";
import { createSession, deleteSession, resolveSession } from "./service";
import { SESSION_COOKIE } from "./tokens";

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  occupation: string | null;
  city: string | null;
  currency: string;
  isDemo: boolean;
}

/** Signs the user in: stores a new session and sets the HttpOnly cookie. */
export async function startSession(userId: string) {
  const userAgent = (await headers()).get("user-agent");
  const { token, expiresAt } = await createSession(prisma, userId, userAgent);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSession(prisma, token);
  store.delete(SESSION_COOKIE);
}

/** The signed-in user for this request, or null. Memoised per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const userId = await resolveSession(prisma, token);
  if (!userId) return null;
  return withUser(userId, (tx) =>
    tx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, occupation: true, city: true, currency: true, isDemo: true },
    }),
  );
});

/** For pages: redirects to /login when there is no valid session. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
