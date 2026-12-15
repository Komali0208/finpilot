import { Prisma, PrismaClient } from "@prisma/client";

export type Tx = Prisma.TransactionClient;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Runs `fn` inside one database transaction whose row-level-security identity
 * is `userId`. `set_config(..., true)` is transaction-local, so the identity
 * can never leak to another request that later reuses the pooled connection.
 */
export async function withUserOn<T>(
  client: PrismaClient,
  userId: string,
  fn: (tx: Tx) => Promise<T>,
  options: { timeout?: number } = {},
): Promise<T> {
  if (!UUID.test(userId)) throw new Error("withUser requires a valid user id");
  return client.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
      return fn(tx);
    },
    { maxWait: 10_000, timeout: options.timeout ?? 20_000 },
  );
}
