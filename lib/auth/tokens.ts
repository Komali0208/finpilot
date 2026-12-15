import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "fp_session";
export const SESSION_TTL_DAYS = 30;

/** 256 bits of randomness, URL-safe. Only ever stored in the user's cookie. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The database stores SHA-256(token), so a leaked sessions table cannot be replayed. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
