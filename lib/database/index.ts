import "server-only";
import { prisma } from "./client";
import { withUserOn, type Tx } from "./scoped";

export { prisma };
export type { Tx };

/** Run `fn` as `userId` under PostgreSQL row-level security. */
export function withUser<T>(userId: string, fn: (tx: Tx) => Promise<T>, options?: { timeout?: number }) {
  return withUserOn(prisma, userId, fn, options);
}
