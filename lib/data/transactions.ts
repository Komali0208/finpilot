import type { PaymentMethod, Prisma, TransactionType } from "@prisma/client";
import { signedAmount, summarize, type Summary } from "@/lib/analytics/core";
import { fromISODate, toISODate, type ISODate } from "@/lib/dates";
import type { Tx } from "@/lib/database/scoped";
import { AppError, notFound } from "@/lib/errors";
import { paiseToDecimalString, toPaise, type Paise } from "@/lib/money";
import type { TransactionInput, TransactionQuery } from "@/lib/validation/schemas";
import { dateFilter } from "./shared";

export interface TransactionRow {
  id: string;
  date: ISODate;
  description: string;
  type: TransactionType;
  amount: Paise;
  signedAmount: Paise;
  paymentMethod: PaymentMethod;
  notes: string | null;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string | null;
  categoryColor: string | null;
  transferId: string | null;
  counterpartyAccountId: string | null;
  counterpartyAccountName: string | null;
}

export interface TransactionPage {
  rows: TransactionRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  summary: Summary;
}

const include = {
  account: { select: { name: true } },
  category: { select: { name: true, color: true } },
  transfer: {
    select: {
      fromAccountId: true,
      toAccountId: true,
      fromAccount: { select: { name: true } },
      toAccount: { select: { name: true } },
    },
  },
} satisfies Prisma.TransactionInclude;

type RowWithRelations = Prisma.TransactionGetPayload<{ include: typeof include }>;

function toRow(r: RowWithRelations): TransactionRow {
  const amount = toPaise(r.amount);
  const out = r.type === "TRANSFER_OUT";
  return {
    id: r.id,
    date: toISODate(r.date),
    description: r.description,
    type: r.type,
    amount,
    signedAmount: signedAmount({ type: r.type, amount }),
    paymentMethod: r.paymentMethod,
    notes: r.notes,
    accountId: r.accountId,
    accountName: r.account.name,
    categoryId: r.categoryId,
    categoryName: r.category?.name ?? null,
    categoryColor: r.category?.color ?? null,
    transferId: r.transferId,
    counterpartyAccountId: r.transfer ? (out ? r.transfer.toAccountId : r.transfer.fromAccountId) : null,
    counterpartyAccountName: r.transfer ? (out ? r.transfer.toAccount.name : r.transfer.fromAccount.name) : null,
  };
}

/**
 * Builds the WHERE clause. A transfer appears once (its outgoing leg) in an
 * unfiltered list; when filtering by account, that account's leg is shown.
 */
export function buildWhere(q: TransactionQuery): Prisma.TransactionWhereInput {
  const where: Prisma.TransactionWhereInput = {};
  const and: Prisma.TransactionWhereInput[] = [];
  if (q.account) where.accountId = q.account;
  if (q.category) where.categoryId = q.category;
  const dates = dateFilter(q.from, q.to);
  if (dates) where.date = dates;
  if (q.type && q.type !== "ALL") {
    if (q.type === "TRANSFER") where.type = q.account ? { in: ["TRANSFER_OUT", "TRANSFER_IN"] } : "TRANSFER_OUT";
    else where.type = q.type;
  } else if (!q.account) {
    and.push({ type: { not: "TRANSFER_IN" } });
  }
  if (q.q) {
    and.push({
      OR: [
        { description: { contains: q.q, mode: "insensitive" } },
        { notes: { contains: q.q, mode: "insensitive" } },
      ],
    });
  }
  if (and.length) where.AND = and;
  return where;
}

function orderBy(q: TransactionQuery): Prisma.TransactionOrderByWithRelationInput[] {
  const dir = q.dir ?? "desc";
  switch (q.sort) {
    case "amount":
      return [{ amount: dir }, { date: "desc" }];
    case "description":
      return [{ description: dir }, { date: "desc" }];
    default:
      return [{ date: dir }, { createdAt: dir }];
  }
}

export async function listTransactions(tx: Tx, q: TransactionQuery): Promise<TransactionPage> {
  const pageSize = q.pageSize ?? 25;
  const where = buildWhere(q);
  const [total, grouped] = await Promise.all([
    tx.transaction.count({ where }),
    tx.transaction.groupBy({ by: ["type"], where, _sum: { amount: true } }),
  ]);
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(q.page ?? 1, pageCount);
  const rows = await tx.transaction.findMany({
    where,
    include,
    orderBy: orderBy(q),
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const summary = summarize(
    grouped.map((g) => ({
      type: g.type,
      amount: g._sum.amount ? toPaise(g._sum.amount) : 0,
      date: "2000-01-01",
      accountId: "",
      categoryId: null,
    })),
  );
  return { rows: rows.map(toRow), total, page, pageSize, pageCount, summary };
}

export async function exportTransactions(tx: Tx, q: TransactionQuery): Promise<TransactionRow[]> {
  const rows = await tx.transaction.findMany({ where: buildWhere(q), include, orderBy: orderBy(q), take: 50_000 });
  return rows.map(toRow);
}

export async function getTransaction(tx: Tx, id: string): Promise<TransactionRow> {
  const row = await tx.transaction.findUnique({ where: { id }, include });
  if (!row) throw notFound("Transaction");
  return toRow(row);
}

async function assertReferences(tx: Tx, input: TransactionInput) {
  const accountIds = [input.accountId, ...(input.type === "TRANSFER" && input.toAccountId ? [input.toAccountId] : [])];
  // RLS means another user's account simply is not found.
  const accounts = await tx.account.findMany({ where: { id: { in: accountIds } }, select: { id: true } });
  if (accounts.length !== new Set(accountIds).size) {
    throw new AppError(422, "Choose one of your accounts.", { accountId: "Choose one of your accounts." });
  }
  if (input.type !== "TRANSFER") {
    const category = await tx.category.findUnique({ where: { id: input.categoryId! }, select: { kind: true } });
    if (!category) throw new AppError(422, "Choose one of your categories.", { categoryId: "Choose one of your categories." });
    const expected = input.type === "INCOME" ? "INCOME" : "EXPENSE";
    if (category.kind !== expected) {
      const message =
        input.type === "INCOME" ? "Income needs an income category." : "Expenses and refunds need an expense category.";
      throw new AppError(422, message, { categoryId: message });
    }
  }
}

/** Creates an income/expense/refund, or a transfer with its two linked legs. Returns the visible row id. */
export async function createEntry(tx: Tx, userId: string, input: TransactionInput): Promise<string> {
  await assertReferences(tx, input);
  const base = {
    userId,
    amount: paiseToDecimalString(input.amount),
    date: fromISODate(input.date),
    description: input.description,
  };
  if (input.type === "TRANSFER") {
    const transfer = await tx.transfer.create({
      data: { ...base, fromAccountId: input.accountId, toAccountId: input.toAccountId! },
    });
    const legs = {
      ...base,
      transferId: transfer.id,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
    };
    const out = await tx.transaction.create({ data: { ...legs, accountId: input.accountId, type: "TRANSFER_OUT" } });
    await tx.transaction.create({ data: { ...legs, accountId: input.toAccountId!, type: "TRANSFER_IN" } });
    return out.id;
  }
  const created = await tx.transaction.create({
    data: {
      ...base,
      accountId: input.accountId,
      categoryId: input.categoryId!,
      type: input.type,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
    },
  });
  return created.id;
}

export async function updateEntry(tx: Tx, userId: string, id: string, input: TransactionInput): Promise<string> {
  const existing = await tx.transaction.findUnique({ where: { id }, select: { transferId: true } });
  if (!existing) throw notFound("Transaction");

  // Transfers span two rows plus a transfers record; replacing them atomically
  // is simpler and safer than patching each piece.
  if (existing.transferId || input.type === "TRANSFER") {
    await assertReferences(tx, input);
    if (existing.transferId) await tx.transfer.delete({ where: { id: existing.transferId } });
    else await tx.transaction.delete({ where: { id } });
    return createEntry(tx, userId, input);
  }

  await assertReferences(tx, input);
  await tx.transaction.update({
    where: { id },
    data: {
      type: input.type,
      amount: paiseToDecimalString(input.amount),
      date: fromISODate(input.date),
      description: input.description,
      accountId: input.accountId,
      categoryId: input.categoryId!,
      paymentMethod: input.paymentMethod,
      notes: input.notes,
    },
  });
  return id;
}

export async function deleteEntry(tx: Tx, id: string): Promise<void> {
  const existing = await tx.transaction.findUnique({ where: { id }, select: { transferId: true } });
  if (!existing) throw notFound("Transaction");
  if (existing.transferId) await tx.transfer.delete({ where: { id: existing.transferId } });
  else await tx.transaction.delete({ where: { id } });
}

const CSV_HEADER = [
  "Date",
  "Description",
  "Type",
  "Amount (INR)",
  "Signed amount (INR)",
  "Category",
  "Account",
  "Transfer counterparty",
  "Payment method",
  "Notes",
];

/** RFC 4180 quoting, plus a guard against spreadsheet formula injection. */
export function csvCell(value: string | number | null): string {
  if (value === null) return "";
  let text = String(value);
  const numeric = /^-?\d+(\.\d+)?$/.test(text);
  if (!numeric && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const TYPE_LABEL: Record<TransactionType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  REFUND: "Refund",
  TRANSFER_OUT: "Transfer out",
  TRANSFER_IN: "Transfer in",
};

export function toCsv(rows: TransactionRow[]): string {
  const lines = [CSV_HEADER.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.description,
        TYPE_LABEL[r.type],
        paiseToDecimalString(r.amount),
        paiseToDecimalString(r.signedAmount),
        r.categoryName,
        r.accountName,
        r.counterpartyAccountName,
        r.paymentMethod,
        r.notes,
      ]
        .map((v) => csvCell(v))
        .join(","),
    );
  }
  return `﻿${lines.join("\r\n")}\r\n`;
}
