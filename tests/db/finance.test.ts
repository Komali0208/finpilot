import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadAccounts } from "@/lib/data/accounts";
import { deleteCategory } from "@/lib/data/categories";
import { loadDashboard } from "@/lib/data/dashboard";
import { createEntry, deleteEntry, exportTransactions, listTransactions, updateEntry } from "@/lib/data/transactions";
import { loadDemoData } from "@/lib/demo/seed";
import { parseFilters } from "@/lib/filters";
import { toPaise } from "@/lib/money";
import type { TransactionInput } from "@/lib/validation/schemas";
import { appClient, as, categoryId, makeAccount, makeUser } from "./helpers";

const ANCHOR = "2026-12-15";
let db: PrismaClient;

beforeAll(async () => {
  db = appClient();
  await db.$connect();
});
afterAll(async () => {
  await db.$disconnect();
});

describe("demo dataset in PostgreSQL", () => {
  let userId: string;

  beforeAll(async () => {
    userId = (await makeUser(db, "Demo Check")).id;
    await as(db, userId, (tx) => loadDemoData(tx, userId, ANCHOR));
  });

  it("dashboard totals equal independent SQL aggregates", async () => {
    const filters = parseFilters({ range: "12m" }, ANCHOR);
    const d = await as(db, userId, (tx) => loadDashboard(tx, filters));
    const [sql] = await as(db, userId, (tx) =>
      tx.$queryRaw<{ income: string; expense: string; refund: string }[]>`
        SELECT COALESCE(SUM(amount) FILTER (WHERE type = 'INCOME'), 0)::text  AS income,
               COALESCE(SUM(amount) FILTER (WHERE type = 'EXPENSE'), 0)::text AS expense,
               COALESCE(SUM(amount) FILTER (WHERE type = 'REFUND'), 0)::text  AS refund
        FROM transactions WHERE date BETWEEN ${filters.range.from}::date AND ${filters.range.to}::date`,
    );
    expect(d.summary.income).toBe(toPaise(sql.income));
    expect(d.summary.grossExpenditure).toBe(toPaise(sql.expense));
    expect(d.summary.refunds).toBe(toPaise(sql.refund));
    expect(d.summary.netExpenditure).toBe(toPaise(sql.expense) - toPaise(sql.refund));
    expect(d.summary.netCashFlow).toBe(toPaise(sql.income) - toPaise(sql.expense) + toPaise(sql.refund));
    expect(d.monthly.reduce((s, m) => s + m.expenditure, 0)).toBe(d.summary.netExpenditure);
    expect(d.breakdown.reduce((s, c) => s + c.amount, 0)).toBe(d.summary.netExpenditure);
  });

  it("account balances reconcile with the generator's closing balances", async () => {
    const accounts = await as(db, userId, (tx) => loadAccounts(tx, ANCHOR));
    const byName = Object.fromEntries(accounts.accounts.map((a) => [a.name, a.balance]));
    expect(byName).toEqual({ "Salary Account": 5_134_100, "Savings Account": 60_254_600, "Cash Wallet": 1_298_800 });
    const last = accounts.history[accounts.history.length - 1];
    expect(last.total).toBe(accounts.totalBalance);
  });

  it("every transfer has exactly two legs that cancel out", async () => {
    const rows = await as(db, userId, (tx) =>
      tx.$queryRaw<{ legs: number; net: string }[]>`
        SELECT count(*)::int AS legs,
               SUM(CASE WHEN type = 'TRANSFER_IN' THEN amount ELSE -amount END)::text AS net
        FROM transactions WHERE transfer_id IS NOT NULL GROUP BY transfer_id`,
    );
    expect(rows.length).toBeGreaterThan(10);
    expect(rows.every((r) => r.legs === 2 && toPaise(r.net) === 0)).toBe(true);
  });

  it("filters change the figures: one account, one category", async () => {
    const all = await as(db, userId, (tx) => loadDashboard(tx, parseFilters({ range: "12m" }, ANCHOR)));
    const cash = all.accounts.find((a) => a.name === "Cash Wallet")!;
    const groceries = all.categories.find((c) => c.name === "Groceries")!;
    const byAccount = await as(db, userId, (tx) => loadDashboard(tx, parseFilters({ range: "12m", account: cash.id }, ANCHOR)));
    const byCategory = await as(db, userId, (tx) => loadDashboard(tx, parseFilters({ range: "12m", category: groceries.id }, ANCHOR)));
    expect(byAccount.totalBalance).toBe(cash.balance);
    expect(byAccount.summary.income).toBe(0); // transfers into cash are not income
    expect(byAccount.summary.netExpenditure).toBeLessThan(all.summary.netExpenditure);
    expect(byCategory.breakdown).toHaveLength(1);
    expect(byCategory.breakdown[0].name).toBe("Groceries");
    expect(byCategory.summary.income).toBe(0);
  });

  it("lists, searches, sorts and paginates; transfers appear once", async () => {
    const q = { from: "2026-01-01", to: ANCHOR };
    const page1 = await as(db, userId, (tx) => listTransactions(tx, { ...q, pageSize: 25 }));
    const transfers = await as(db, userId, (tx) => listTransactions(tx, { ...q, type: "TRANSFER", pageSize: 100 }));
    const transferCount = await as(db, userId, (tx) => tx.transfer.count());
    expect(transfers.total).toBe(transferCount);
    expect(page1.rows).toHaveLength(25);
    expect(page1.rows[0].date >= page1.rows[24].date).toBe(true);
    const swiggy = await as(db, userId, (tx) => listTransactions(tx, { ...q, q: "swiggy" }));
    expect(swiggy.total).toBeGreaterThan(0);
    expect(swiggy.rows.every((r) => /swiggy/i.test(r.description))).toBe(true);
    const byAmount = await as(db, userId, (tx) => listTransactions(tx, { ...q, sort: "amount", dir: "desc", pageSize: 5 }));
    expect(byAmount.rows[0].amount).toBeGreaterThanOrEqual(byAmount.rows[4].amount);
    const last = await as(db, userId, (tx) => listTransactions(tx, { ...q, page: 9999 }));
    expect(last.page).toBe(last.pageCount);
    const exported = await as(db, userId, (tx) => exportTransactions(tx, q));
    expect(exported.length).toBe(page1.total);
  });
});

describe("creating, editing and deleting entries", () => {
  let userId: string;
  let salary: string;
  let savings: string;
  let food: string;
  let pay: string;
  const base = { paymentMethod: "UPI" as const, notes: null, toAccountId: null };

  beforeAll(async () => {
    userId = (await makeUser(db, "Crud")).id;
    salary = await makeAccount(db, userId, "Salary", "10000");
    savings = await makeAccount(db, userId, "Savings", "0");
    food = await categoryId(db, userId, "Dining");
    pay = await categoryId(db, userId, "Salary");
  });

  const dashboard = () => as(db, userId, (tx) => loadDashboard(tx, parseFilters({ range: "custom", from: "2026-03-01", to: "2026-03-31" }, ANCHOR)));
  const create = (input: TransactionInput) => as(db, userId, (tx) => createEntry(tx, userId, input));

  it("starts empty: zero totals, undefined savings rate, no insights", async () => {
    const d = await dashboard();
    expect(d.hasAnyData).toBe(false);
    expect(d.summary).toMatchObject({ income: 0, netExpenditure: 0, savingsRate: null });
    expect(d.insights).toEqual([]);
    expect(d.changes.income.percent).toBe(0);
    expect(d.totalBalance).toBe(1_000_000);
  });

  it("handles a zero-income period without dividing by zero", async () => {
    await create({ ...base, type: "EXPENSE", date: "2026-03-05", description: "Dinner", amount: 1_200_00, accountId: salary, categoryId: food });
    const d = await dashboard();
    expect(d.summary.savingsRate).toBeNull();
    expect(d.summary.netCashFlow).toBe(-1_200_00);
    expect(d.insights[0].id).toBe("no-income");
  });

  it("transfers move balances without touching income or expenditure", async () => {
    await create({ ...base, type: "INCOME", date: "2026-03-01", description: "Salary", amount: 50_000_00, accountId: salary, categoryId: pay });
    const before = await dashboard();
    const id = await create({ ...base, type: "TRANSFER", date: "2026-03-02", description: "To savings", amount: 20_000_00, accountId: salary, categoryId: null, toAccountId: savings });
    const after = await dashboard();
    expect(after.summary.income).toBe(before.summary.income);
    expect(after.summary.netExpenditure).toBe(before.summary.netExpenditure);
    expect(after.totalBalance).toBe(before.totalBalance);
    const bal = Object.fromEntries(after.accounts.map((a) => [a.name, a.balance]));
    expect(bal).toEqual({ Salary: 10_000_00 + 50_000_00 - 1_200_00 - 20_000_00, Savings: 20_000_00 });

    // Editing a transfer's amount rewrites both legs.
    const newId = await as(db, userId, (tx) =>
      updateEntry(tx, userId, id, { ...base, type: "TRANSFER", date: "2026-03-02", description: "To savings", amount: 5_000_00, accountId: salary, categoryId: null, toAccountId: savings }),
    );
    const edited = await dashboard();
    expect(edited.accounts.find((a) => a.name === "Savings")!.balance).toBe(5_000_00);

    // Deleting one leg removes the whole transfer.
    await as(db, userId, (tx) => deleteEntry(tx, newId));
    const legs = await as(db, userId, (tx) => tx.transaction.count({ where: { transferId: { not: null } } }));
    expect(legs).toBe(0);
    expect(await as(db, userId, (tx) => tx.transfer.count())).toBe(0);
  });

  it("refunds reduce net expenditure in their category", async () => {
    const refundId = await create({ ...base, type: "REFUND", date: "2026-03-08", description: "Refund", amount: 200_00, accountId: salary, categoryId: food });
    const d = await dashboard();
    expect(d.summary.grossExpenditure).toBe(1_200_00);
    expect(d.summary.netExpenditure).toBe(1_000_00);
    expect(d.breakdown.find((c) => c.name === "Dining")!.amount).toBe(1_000_00);
    expect(d.summary.savingsRate).toBeCloseTo(((50_000_00 - 1_000_00) / 50_000_00) * 100);

    // Editing a normal transaction in place.
    await as(db, userId, (tx) =>
      updateEntry(tx, userId, refundId, { ...base, type: "REFUND", date: "2026-03-08", description: "Refund", amount: 300_00, accountId: salary, categoryId: food }),
    );
    expect((await dashboard()).summary.netExpenditure).toBe(900_00);
  });

  it("rejects an income booked to an expense category, at both layers", async () => {
    await expect(
      create({ ...base, type: "INCOME", date: "2026-03-09", description: "Wrong", amount: 1_00, accountId: salary, categoryId: food }),
    ).rejects.toThrow(/income category/);
    await expect(
      as(db, userId, (tx) =>
        tx.transaction.create({ data: { userId, accountId: salary, categoryId: food, type: "INCOME", amount: "1", date: new Date("2026-03-09"), description: "x", paymentMethod: "UPI" } }),
      ),
    ).rejects.toThrow(/income category/);
  });

  it("enforces CHECK constraints in PostgreSQL", async () => {
    const insert = (data: Record<string, unknown>) =>
      as(db, userId, (tx) =>
        tx.transaction.create({
          data: { userId, accountId: salary, categoryId: food, type: "EXPENSE", amount: "10", date: new Date("2026-03-09"), description: "ok", paymentMethod: "UPI", ...data },
        }),
      );
    await expect(insert({ amount: "-5" })).rejects.toThrow(/transactions_amount_positive/);
    await expect(insert({ amount: "0" })).rejects.toThrow(/transactions_amount_positive/);
    await expect(insert({ description: "   " })).rejects.toThrow(/transactions_description_not_blank/);
    await expect(insert({ categoryId: null })).rejects.toThrow(/transactions_shape/);
    await expect(
      as(db, userId, (tx) => tx.transfer.create({ data: { userId, fromAccountId: salary, toAccountId: salary, amount: "5", date: new Date("2026-03-09"), description: "loop" } })),
    ).rejects.toThrow(/transfers_distinct_accounts/);
    await expect(
      as(db, userId, (tx) => tx.account.create({ data: { userId, name: "Bad", type: "CASH", color: "green" } })),
    ).rejects.toThrow(/accounts_color_hex/);
  });

  it("moves transactions when a used category is deleted", async () => {
    const other = await categoryId(db, userId, "Other expense");
    await expect(as(db, userId, (tx) => deleteCategory(tx, food))).rejects.toThrow(/Choose a category/);
    await expect(as(db, userId, (tx) => deleteCategory(tx, food, pay))).rejects.toThrow(/same type/);
    await as(db, userId, (tx) => deleteCategory(tx, food, other));
    const moved = await as(db, userId, (tx) => tx.transaction.count({ where: { categoryId: other } }));
    expect(moved).toBe(2);
  });
});
