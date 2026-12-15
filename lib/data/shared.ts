import { Prisma, type TransactionType } from "@prisma/client";
import type { Txn } from "@/lib/analytics/core";
import { fromISODate, toISODate, type ISODate } from "@/lib/dates";
import { toPaise, type Paise } from "@/lib/money";
import type { Tx } from "@/lib/database/scoped";

export function toTxn(row: {
  date: Date;
  type: TransactionType;
  amount: Prisma.Decimal;
  accountId: string;
  categoryId: string | null;
}): Txn {
  return {
    date: toISODate(row.date),
    type: row.type,
    amount: toPaise(row.amount),
    accountId: row.accountId,
    categoryId: row.categoryId,
  };
}

export const SIGNED_AMOUNT_SQL = Prisma.sql`CASE WHEN t.type IN ('INCOME', 'REFUND', 'TRANSFER_IN') THEN t.amount ELSE -t.amount END`;

/**
 * Account balances as of several dates in one query: opening balance plus all
 * signed activity on or before each date. Runs under RLS, so it only ever
 * sees the current user's accounts and transactions.
 */
export async function balancesAsOf(tx: Tx, dates: ISODate[]): Promise<Map<string, Paise[]>> {
  const columns = dates.map(
    (d, i) =>
      Prisma.sql`(a.opening_balance + COALESCE(SUM(${SIGNED_AMOUNT_SQL}) FILTER (WHERE t.date <= ${d}::date), 0))::text AS ${Prisma.raw(`b${i}`)}`,
  );
  const rows = await tx.$queryRaw<Record<string, string>[]>`
    SELECT a.id, ${Prisma.join(columns)}
    FROM accounts a
    LEFT JOIN transactions t ON t.account_id = a.id
    GROUP BY a.id, a.opening_balance`;
  return new Map(rows.map((r) => [r.id, dates.map((_, i) => toPaise(r[`b${i}`]))]));
}

export function dateFilter(from?: ISODate, to?: ISODate) {
  if (!from && !to) return undefined;
  return { ...(from ? { gte: fromISODate(from) } : {}), ...(to ? { lte: fromISODate(to) } : {}) };
}
