import type { AccountType, Prisma, TransactionType } from "@prisma/client";
import {
  averageDailySpending,
  balanceHistory,
  categoryBreakdown,
  change,
  compareCategories,
  monthlySeries,
  pointChange,
  spendingSpikes,
  summarize,
  type BalancePoint,
  type CategoryComparison,
  type CategoryInfo,
  type CategorySpend,
  type Change,
  type MonthPoint,
  type Spike,
  type Summary,
} from "@/lib/analytics/core";
import { buildInsights, type Insight } from "@/lib/analytics/insights";
import { addDays, fromISODate, toISODate, type ISODate } from "@/lib/dates";
import type { Tx } from "@/lib/database/scoped";
import type { Filters } from "@/lib/filters";
import { toPaise, type Paise } from "@/lib/money";
import { balancesAsOf, toTxn } from "./shared";

export interface AccountSummary {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  color: string;
  isArchived: boolean;
  openingBalance: Paise;
  balance: Paise;
  previousBalance: Paise;
}

export interface RecentTransaction {
  id: string;
  date: ISODate;
  description: string;
  type: TransactionType;
  amount: Paise;
  categoryName: string | null;
  categoryColor: string | null;
  accountName: string;
  counterpartyAccountName: string | null;
}

export interface DashboardData {
  range: { from: ISODate; to: ISODate };
  previous: { from: ISODate; to: ISODate };
  label: string;
  accounts: AccountSummary[];
  categories: CategoryInfo[];
  summary: Summary;
  previousSummary: Summary;
  hasPreviousData: boolean;
  hasAnyData: boolean;
  totalBalance: Paise;
  previousTotalBalance: Paise;
  changes: {
    balance: Change;
    income: Change;
    expenditure: Change;
    netCashFlow: Change;
    savingsRatePoints: number | null;
    averageDaily: Change;
  };
  averageDaily: Paise;
  previousAverageDaily: Paise;
  monthly: MonthPoint[];
  balanceHistory: BalancePoint[];
  breakdown: CategorySpend[];
  comparisons: CategoryComparison[];
  spikes: Spike[];
  insights: Insight[];
  recent: RecentTransaction[];
}

const txnSelect = { date: true, type: true, amount: true, accountId: true, categoryId: true } as const;

export async function loadDashboard(tx: Tx, filters: Filters): Promise<DashboardData> {
  const { range, previous } = filters;

  const [accountRows, categoryRows] = await Promise.all([
    tx.account.findMany({ orderBy: [{ isArchived: "asc" }, { createdAt: "asc" }] }),
    tx.category.findMany({ orderBy: { name: "asc" } }),
  ]);
  const categories: CategoryInfo[] = categoryRows.map((c) => ({ id: c.id, name: c.name, color: c.color, kind: c.kind }));

  // An unknown id in the URL (deleted, or another user's) simply matches nothing.
  const where: Prisma.TransactionWhereInput = {
    ...(filters.accountId ? { accountId: filters.accountId } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
  };

  const earliest = previous.from < range.from ? previous.from : range.from;
  const [rows, balances, anyCount, recentRows] = await Promise.all([
    tx.transaction.findMany({
      where: { ...where, date: { gte: fromISODate(earliest), lte: fromISODate(range.to) } },
      select: txnSelect,
    }),
    balancesAsOf(tx, [addDays(range.from, -1), range.to, previous.to]),
    tx.transaction.count(),
    tx.transaction.findMany({
      where: {
        ...where,
        date: { gte: fromISODate(range.from), lte: fromISODate(range.to) },
        ...(filters.accountId ? {} : { type: { not: "TRANSFER_IN" } }),
      },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 8,
      include: {
        category: { select: { name: true, color: true } },
        account: { select: { name: true } },
        transfer: { select: { fromAccount: { select: { name: true } }, toAccount: { select: { name: true } } } },
      },
    }),
  ]);

  const all = rows.map(toTxn);
  const current = all.filter((t) => t.date >= range.from && t.date <= range.to);
  const prior = all.filter((t) => t.date >= previous.from && t.date <= previous.to);

  const accounts: AccountSummary[] = accountRows.map((a) => {
    const [, end, prevEnd] = balances.get(a.id) ?? [0, 0, 0];
    return {
      id: a.id,
      name: a.name,
      type: a.type,
      institution: a.institution,
      color: a.color,
      isArchived: a.isArchived,
      openingBalance: toPaise(a.openingBalance),
      balance: end,
      previousBalance: prevEnd,
    };
  });

  const inScope = filters.accountId ? accounts.filter((a) => a.id === filters.accountId) : accounts;
  const totalBalance = inScope.reduce((s, a) => s + a.balance, 0);
  const previousTotalBalance = inScope.reduce((s, a) => s + a.previousBalance, 0);

  const summary = summarize(current);
  const previousSummary = summarize(prior);
  const hasPreviousData = prior.length > 0;
  const averageDaily = averageDailySpending(summary.netExpenditure, range.from, range.to);
  const previousAverageDaily = averageDailySpending(previousSummary.netExpenditure, previous.from, previous.to);

  const breakdown = categoryBreakdown(current, categories);
  const comparisons = compareCategories(breakdown, categoryBreakdown(prior, categories));
  const spikes = spendingSpikes(current, categories, range.from, range.to);

  const startBalances: Record<string, Paise> = {};
  for (const a of inScope) startBalances[a.id] = (balances.get(a.id) ?? [0])[0];
  // Balance history ignores the category filter: balances are account-level.
  const balanceRows = filters.categoryId
    ? (
        await tx.transaction.findMany({
          where: {
            ...(filters.accountId ? { accountId: filters.accountId } : {}),
            date: { gte: fromISODate(range.from), lte: fromISODate(range.to) },
          },
          select: txnSelect,
        })
      ).map(toTxn)
    : current;

  return {
    range,
    previous,
    label: filters.label,
    accounts,
    categories,
    summary,
    previousSummary,
    hasPreviousData,
    hasAnyData: anyCount > 0,
    totalBalance,
    previousTotalBalance,
    changes: {
      balance: change(totalBalance, previousTotalBalance),
      income: change(summary.income, previousSummary.income),
      expenditure: change(summary.netExpenditure, previousSummary.netExpenditure),
      netCashFlow: change(summary.netCashFlow, previousSummary.netCashFlow),
      savingsRatePoints: hasPreviousData ? pointChange(summary.savingsRate, previousSummary.savingsRate) : null,
      averageDaily: change(averageDaily, previousAverageDaily),
    },
    averageDaily,
    previousAverageDaily,
    monthly: monthlySeries(current, range.from, range.to),
    balanceHistory: balanceHistory(
      inScope.map((a) => ({ id: a.id, name: a.name, color: a.color, openingBalance: a.openingBalance })),
      startBalances,
      balanceRows,
      range.from,
      range.to,
    ),
    breakdown,
    comparisons,
    spikes,
    insights: buildInsights({
      current: summary,
      previous: previousSummary,
      categories: breakdown,
      comparisons,
      spikes,
      transactions: current,
      averageDaily,
      previousAverageDaily,
      hasPreviousData,
    }),
    recent: recentRows.map((r) => ({
      id: r.id,
      date: toISODate(r.date),
      description: r.description,
      type: r.type,
      amount: toPaise(r.amount),
      categoryName: r.category?.name ?? null,
      categoryColor: r.category?.color ?? null,
      accountName: r.account.name,
      counterpartyAccountName:
        r.type === "TRANSFER_OUT"
          ? (r.transfer?.toAccount.name ?? null)
          : r.type === "TRANSFER_IN"
            ? (r.transfer?.fromAccount.name ?? null)
            : null,
    })),
  };
}
