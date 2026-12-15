import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { withUserOn } from "@/lib/database/scoped";
import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import { getDummyHash, hashPassword, verifyPassword } from "./password";
import { generateSessionToken, hashSessionToken, SESSION_TTL_DAYS } from "./tokens";

/**
 * Authentication primitives. Each takes the Prisma client explicitly so the
 * same code runs in route handlers and against the test database.
 */

export class EmailTakenError extends Error {
  constructor() {
    super("An account with this email already exists.");
  }
}

export interface NewUser {
  email: string;
  name: string;
  password: string;
  occupation?: string | null;
  city?: string | null;
  isDemo?: boolean;
}

export async function emailExists(client: PrismaClient, email: string): Promise<boolean> {
  const rows = await client.$queryRaw<{ exists: boolean }[]>`SELECT auth_email_exists(${email}) AS "exists"`;
  return rows[0]?.exists === true;
}

/** Creates the user and their default categories. Returns the new user id. */
export async function registerUser(client: PrismaClient, input: NewUser): Promise<string> {
  const email = input.email.trim().toLowerCase();
  if (await emailExists(client, email)) throw new EmailTakenError();

  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  try {
    await withUserOn(client, id, async (tx) => {
      await tx.user.create({
        data: {
          id,
          email,
          name: input.name.trim(),
          passwordHash,
          occupation: input.occupation?.trim() || null,
          city: input.city?.trim() || null,
          isDemo: input.isDemo ?? false,
        },
      });
      await tx.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: id })),
      });
    });
  } catch (error) {
    // Two registrations racing for one email: the unique index decides.
    if (error instanceof Error && "code" in error && error.code === "P2002") throw new EmailTakenError();
    throw error;
  }
  return id;
}

/** Returns the user id when the credentials match, otherwise null. */
export async function verifyCredentials(
  client: PrismaClient,
  email: string,
  password: string,
): Promise<string | null> {
  const rows = await client.$queryRaw<{ user_id: string; password_hash: string }[]>`
    SELECT user_id, password_hash FROM auth_find_user_by_email(${email})`;
  const row = rows[0];
  if (!row) {
    await verifyPassword(password, await getDummyHash());
    return null;
  }
  return (await verifyPassword(password, row.password_hash)) ? row.user_id : null;
}

export async function createSession(
  client: PrismaClient,
  userId: string,
  userAgent?: string | null,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await withUserOn(client, userId, (tx) =>
    tx.session.create({
      data: { id: hashSessionToken(token), userId, expiresAt, userAgent: userAgent?.slice(0, 255) ?? null },
    }),
  );
  // Opportunistic cleanup keeps the table small without a scheduler.
  if (Math.random() < 0.05) await client.$queryRaw`SELECT auth_purge_expired_sessions()`;
  return { token, expiresAt };
}

/** Resolves a raw session token to its user id, or null if unknown/expired. */
export async function resolveSession(client: PrismaClient, token: string): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const rows = await client.$queryRaw<{ user_id: string | null }[]>`
    SELECT auth_session_user(${hashSessionToken(token)}) AS user_id`;
  return rows[0]?.user_id ?? null;
}

export async function deleteSession(client: PrismaClient, token: string): Promise<void> {
  const userId = await resolveSession(client, token);
  if (!userId) return;
  await withUserOn(client, userId, (tx) => tx.session.deleteMany({ where: { id: hashSessionToken(token) } }));
}
