import type { AccountType } from "@prisma/client";
import { balanceHistory, signedAmount, type BalancePoint } from "@/lib/analytics/core";
import { addDays, addMonths, fromISODate, startOfMonth, todayISO, toISODate, type ISODate } from "@/lib/dates";
import type { Tx } from "@/lib/database/scoped";
import { AppError, notFound } from "@/lib/errors";
import { paiseToDecimalString, toPaise, type Paise } from "@/lib/money";
import type { AccountInput } from "@/lib/validation/schemas";
import { balancesAsOf, toTxn } from "./shared";

export interface AccountDetail {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  color: string;
  isArchived: boolean;
  openingBalance: Paise;
  balance: Paise;
  inflow: Paise;
  outflow: Paise;
  transactionCount: number;
  lastActivity: ISODate | null;
}

export interface AccountsOverview {
  accounts: AccountDetail[];
  totalBalance: Paise;
  history: BalancePoint[];
  asOf: ISODate;
}

/** Balances as of today plus 12 months of month-end history for every account. */
export async function loadAccounts(tx: Tx, today: ISODate = todayISO()): Promise<AccountsOverview> {
  const from = startOfMonth(addMonths(today, -11));
  const [rows, stats, balances, recent] = await Promise.all([
    tx.account.findMany({ orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }] }),
    tx.transaction.groupBy({
      by: ["accountId", "type"],
      _sum: { amount: true },
      _count: true,
      _max: { date: true },
      where: { date: { lte: fromISODate(today) } },
    }),
    balancesAsOf(tx, [addDays(from, -1), today]),
    tx.transaction.findMany({
      where: { date: { gte: fromISODate(from), lte: fromISODate(today) } },
      select: { date: true, type: true, amount: true, accountId: true, categoryId: true },
    }),
  ]);

  const accounts: AccountDetail[] = rows.map((a) => {
    const mine = stats.filter((s) => s.accountId === a.id);
    let inflow = 0;
    let outflow = 0;
    let count = 0;
    let last: Date | null = null;
    for (const s of mine) {
      const amount = s._sum.amount ? toPaise(s._sum.amount) : 0;
      const signed = signedAmount({ type: s.type, amount });
      if (signed >= 0) inflow += signed;
      else outflow -= signed;
      count += s._count;
      if (s._max.date && (!last || s._max.date > last)) last = s._max.date;
    }
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      institution: a.institution,
      color: a.color,
      isArchived: a.isArchived,
      openingBalance: toPaise(a.openingBalance),
      balance: (balances.get(a.id) ?? [0, toPaise(a.openingBalance)])[1],
      inflow,
      outflow,
      transactionCount: count,
      lastActivity: last ? toISODate(last) : null,
    };
  });

  const start: Record<string, Paise> = {};
  for (const a of accounts) start[a.id] = (balances.get(a.id) ?? [a.openingBalance])[0];

  return {
    accounts,
    totalBalance: accounts.reduce((s, a) => s + a.balance, 0),
    history: balanceHistory(
      accounts.map((a) => ({ id: a.id, name: a.name, color: a.color, openingBalance: a.openingBalance })),
      start,
      recent.map(toTxn),
      from,
      today,
    ),
    asOf: today,
  };
}

export async function createAccount(tx: Tx, userId: string, input: AccountInput) {
  return tx.account.create({
    data: {
      userId,
      name: input.name,
      type: input.type,
      institution: input.institution,
      openingBalance: paiseToDecimalString(input.openingBalance),
      color: input.color,
    },
    select: { id: true },
  });
}

export async function updateAccount(tx: Tx, id: string, input: AccountInput) {
  const existing = await tx.account.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Account");
  return tx.account.update({
    where: { id },
    data: {
      name: input.name,
      type: input.type,
      institution: input.institution,
      openingBalance: paiseToDecimalString(input.openingBalance),
      color: input.color,
      ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
    },
    select: { id: true },
  });
}

/** Accounts with history are archived rather than deleted, so balances stay explainable. */
export async function deleteAccount(tx: Tx, id: string) {
  const existing = await tx.account.findUnique({ where: { id }, select: { id: true } });
  if (!existing) throw notFound("Account");
  const used = await tx.transaction.count({ where: { accountId: id } });
  if (used > 0) {
    throw new AppError(409, `This account has ${used} transactions. Archive it instead, or delete its transactions first.`);
  }
  await tx.account.delete({ where: { id } });
}
