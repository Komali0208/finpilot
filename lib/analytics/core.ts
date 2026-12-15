/**
 * Descriptive financial analytics. Pure functions over integer paise, so they
 * are exact, deterministic and unit-tested independently of the database.
 *
 * Definitions (see README, "Financial calculations"):
 *   income            sum of INCOME
 *   gross expenditure sum of EXPENSE
 *   refunds           sum of REFUND
 *   net expenditure   gross expenditure − refunds
 *   net cash flow     income − net expenditure
 *   savings rate      net cash flow ÷ income × 100 (undefined when income = 0)
 * Transfers move money between the user's own accounts. They change account
 * balances but are never counted as income or expenditure.
 */
import type { TransactionType } from "@prisma/client";
import { addMonths, daysBetweenInclusive, monthKey, monthsInRange, type ISODate } from "@/lib/dates";
import type { Paise } from "@/lib/money";

export interface Txn {
  date: ISODate;
  type: TransactionType;
  amount: Paise;
  accountId: string;
  categoryId: string | null;
}

export interface Summary {
  income: Paise;
  grossExpenditure: Paise;
  refunds: Paise;
  netExpenditure: Paise;
  netCashFlow: Paise;
  /** null when there is no income in the period. */
  savingsRate: number | null;
  transactionCount: number;
  transferVolume: Paise;
}

/** Effect of a transaction on its account's balance. */
export function signedAmount(t: Pick<Txn, "type" | "amount">): Paise {
  switch (t.type) {
    case "INCOME":
    case "REFUND":
    case "TRANSFER_IN":
      return t.amount;
    case "EXPENSE":
    case "TRANSFER_OUT":
      return -t.amount;
  }
}

export function summarize(txns: readonly Txn[]): Summary {
  let income = 0;
  let gross = 0;
  let refunds = 0;
  let transfers = 0;
  let count = 0;
  for (const t of txns) {
    if (t.type === "INCOME") income += t.amount;
    else if (t.type === "EXPENSE") gross += t.amount;
    else if (t.type === "REFUND") refunds += t.amount;
    else if (t.type === "TRANSFER_OUT") transfers += t.amount;
    if (t.type !== "TRANSFER_IN" && t.type !== "TRANSFER_OUT") count += 1;
  }
  const netExpenditure = gross - refunds;
  const netCashFlow = income - netExpenditure;
  return {
    income,
    grossExpenditure: gross,
    refunds,
    netExpenditure,
    netCashFlow,
    savingsRate: savingsRate(netCashFlow, income),
    transactionCount: count,
    transferVolume: transfers,
  };
}

export function savingsRate(netCashFlow: Paise, income: Paise): number | null {
  return income > 0 ? (netCashFlow / income) * 100 : null;
}

export interface Change {
  /** Percentage change, or null when the previous value is zero (no basis). */
  percent: number | null;
  absolute: number;
  direction: "up" | "down" | "flat";
}

/**
 * Relative change from `previous` to `current`. Dividing by |previous| keeps
 * the sign meaningful when the base is negative (e.g. net cash flow).
 * A zero base has no defined percentage: percent is null and the UI says
 * "no prior data" or "new" instead of showing Infinity.
 */
export function change(current: number, previous: number): Change {
  const absolute = current - previous;
  const direction = absolute > 0 ? "up" : absolute < 0 ? "down" : "flat";
  if (previous === 0) return { percent: current === 0 ? 0 : null, absolute, direction };
  return { percent: (absolute / Math.abs(previous)) * 100, absolute, direction };
}

/** Difference in percentage points between two rates (either may be undefined). */
export function pointChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return current - previous;
}

export function averageDailySpending(netExpenditure: Paise, from: ISODate, to: ISODate): Paise {
  const days = daysBetweenInclusive(from, to);
  return days > 0 ? Math.round(netExpenditure / days) : 0;
}

export interface MonthPoint {
  month: string;
  income: Paise;
  expenditure: Paise;
  refunds: Paise;
  net: Paise;
  savingsRate: number | null;
  /** Change versus the previous month in the series (null for the first). */
  expenditureChange: Change | null;
  netChange: Change | null;
}

export function monthlySeries(txns: readonly Txn[], from: ISODate, to: ISODate): MonthPoint[] {
  const buckets = new Map<string, Txn[]>(monthsInRange(from, to).map((m) => [m, []]));
  for (const t of txns) buckets.get(monthKey(t.date))?.push(t);
  const points: MonthPoint[] = [];
  for (const [month, list] of buckets) {
    const s = summarize(list);
    const prev = points[points.length - 1];
    points.push({
      month,
      income: s.income,
      expenditure: s.netExpenditure,
      refunds: s.refunds,
      net: s.netCashFlow,
      savingsRate: s.savingsRate,
      expenditureChange: prev ? change(s.netExpenditure, prev.expenditure) : null,
      netChange: prev ? change(s.netCashFlow, prev.net) : null,
    });
  }
  return points;
}

export interface CategoryInfo {
  id: string;
  name: string;
  color: string;
  kind: "INCOME" | "EXPENSE";
}

export interface CategorySpend {
  categoryId: string;
  name: string;
  color: string;
  gross: Paise;
  refunds: Paise;
  /** Net spend: expenses minus refunds in the category. */
  amount: Paise;
  /** Share of total net expenditure in percent; null when total ≤ 0. */
  share: number | null;
  count: number;
}

/** Net expenditure per expense category, largest first. */
export function categoryBreakdown(txns: readonly Txn[], categories: readonly CategoryInfo[]): CategorySpend[] {
  const info = new Map(categories.map((c) => [c.id, c]));
  const rows = new Map<string, CategorySpend>();
  for (const t of txns) {
    if ((t.type !== "EXPENSE" && t.type !== "REFUND") || !t.categoryId) continue;
    const c = info.get(t.categoryId);
    let row = rows.get(t.categoryId);
    if (!row) {
      row = {
        categoryId: t.categoryId,
        name: c?.name ?? "Uncategorised",
        color: c?.color ?? "#64748B",
        gross: 0,
        refunds: 0,
        amount: 0,
        share: null,
        count: 0,
      };
      rows.set(t.categoryId, row);
    }
    if (t.type === "EXPENSE") {
      row.gross += t.amount;
      row.count += 1;
    } else {
      row.refunds += t.amount;
    }
    row.amount = row.gross - row.refunds;
  }
  const list = [...rows.values()];
  const total = list.reduce((s, r) => s + r.amount, 0);
  for (const r of list) r.share = total > 0 ? (r.amount / total) * 100 : null;
  return list.sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
}

export interface CategoryComparison {
  categoryId: string;
  name: string;
  color: string;
  current: Paise;
  previous: Paise;
  change: Change;
}

export function compareCategories(
  current: readonly CategorySpend[],
  previous: readonly CategorySpend[],
): CategoryComparison[] {
  const prev = new Map(previous.map((p) => [p.categoryId, p]));
  const ids = new Set([...current.map((c) => c.categoryId), ...previous.map((p) => p.categoryId)]);
  const cur = new Map(current.map((c) => [c.categoryId, c]));
  return [...ids]
    .map((id) => {
      const c = cur.get(id);
      const p = prev.get(id);
      const meta = c ?? p!;
      return {
        categoryId: id,
        name: meta.name,
        color: meta.color,
        current: c?.amount ?? 0,
        previous: p?.amount ?? 0,
        change: change(c?.amount ?? 0, p?.amount ?? 0),
      };
    })
    .sort((a, b) => b.current - a.current || b.previous - a.previous);
}

export interface AccountInfo {
  id: string;
  name: string;
  color: string;
  openingBalance: Paise;
}

export interface BalancePoint {
  month: string;
  /** Balance per account id at the end of the month (or at `to`). */
  balances: Record<string, Paise>;
  total: Paise;
}

/**
 * Month-end balance history. `balancesAtStart` are balances on the day before
 * `from` (opening balance + all activity before the range), computed in SQL.
 */
export function balanceHistory(
  accounts: readonly AccountInfo[],
  balancesAtStart: Record<string, Paise>,
  txns: readonly Txn[],
  from: ISODate,
  to: ISODate,
): BalancePoint[] {
  const running: Record<string, Paise> = {};
  for (const a of accounts) running[a.id] = balancesAtStart[a.id] ?? a.openingBalance;
  const byMonth = new Map<string, Txn[]>(monthsInRange(from, to).map((m) => [m, []]));
  for (const t of txns) if (t.date >= from && t.date <= to) byMonth.get(monthKey(t.date))?.push(t);
  const points: BalancePoint[] = [];
  for (const [month, list] of byMonth) {
    for (const t of list) if (t.accountId in running) running[t.accountId] += signedAmount(t);
    const balances = { ...running };
    points.push({ month, balances, total: Object.values(balances).reduce((s, v) => s + v, 0) });
  }
  return points;
}

export interface Spike {
  categoryId: string;
  name: string;
  month: string;
  amount: Paise;
  baseline: Paise;
  ratio: number;
}

/**
 * Category-months whose net spend is well above that category's typical month
 * in the selected period. Baseline = median of the category's other months
 * (median, so one spike does not hide another). Flagged when spend is at least
 * 1.5× the baseline and at least ₹1,500 above it. Categories without a regular
 * monthly baseline (median under ₹500, e.g. occasional travel) are skipped, since
 * any month with spending would look "unusual". Needs three months of data.
 */
export function spendingSpikes(
  txns: readonly Txn[],
  categories: readonly CategoryInfo[],
  from: ISODate,
  to: ISODate,
): Spike[] {
  const months = monthsInRange(from, to);
  if (months.length < 3) return [];
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const perCategory = new Map<string, Map<string, Paise>>();
  for (const t of txns) {
    if ((t.type !== "EXPENSE" && t.type !== "REFUND") || !t.categoryId) continue;
    const m = monthKey(t.date);
    const map = perCategory.get(t.categoryId) ?? new Map<string, Paise>();
    map.set(m, (map.get(m) ?? 0) + (t.type === "EXPENSE" ? t.amount : -t.amount));
    perCategory.set(t.categoryId, map);
  }
  const spikes: Spike[] = [];
  for (const [categoryId, map] of perCategory) {
    for (const month of months) {
      const amount = map.get(month) ?? 0;
      const others = months.filter((m) => m !== month).map((m) => map.get(m) ?? 0);
      const baseline = median(others);
      if (baseline >= 500_00 && amount >= baseline * 1.5 && amount - baseline >= 1_500_00) {
        spikes.push({
          categoryId,
          name: names.get(categoryId) ?? "Uncategorised",
          month,
          amount,
          baseline,
          ratio: baseline > 0 ? amount / baseline : Infinity,
        });
      }
    }
  }
  return spikes.sort((a, b) => b.amount - b.baseline - (a.amount - a.baseline));
}

export function median(values: readonly number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export interface DateRange {
  from: ISODate;
  to: ISODate;
}

/** The previous comparable period: same months shifted back, or same length. */
export function previousPeriod(range: DateRange, monthsSpan: number | null): DateRange {
  if (monthsSpan) {
    return { from: addMonths(range.from, -monthsSpan), to: addMonths(range.to, -monthsSpan) };
  }
  const days = daysBetweenInclusive(range.from, range.to);
  const prevTo = shiftDays(range.from, -1);
  return { from: shiftDays(prevTo, -(days - 1)), to: prevTo };
}

function shiftDays(value: ISODate, days: number): ISODate {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
