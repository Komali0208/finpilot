import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { registerUser, verifyCredentials } from "@/lib/auth/service";
import { withUserOn, type Tx } from "@/lib/database/scoped";
import { fromISODate, isISODate, todayISO, type ISODate } from "@/lib/dates";
import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import { paiseToDecimalString } from "@/lib/money";
import { DEMO_EMAIL, DEMO_PASSWORD, DEMO_PROFILE, generateDemoData, type AccountKey } from "./generator";

export function demoAnchorDate(): ISODate {
  const fromEnv = process.env.DEMO_ANCHOR_DATE?.trim();
  return fromEnv && isISODate(fromEnv) ? fromEnv : todayISO();
}

/** Finds the demo user, creating it on first use. */
export async function ensureDemoUser(client: PrismaClient): Promise<{ userId: string; created: boolean }> {
  const existing = await verifyCredentials(client, DEMO_EMAIL, DEMO_PASSWORD);
  if (existing) return { userId: existing, created: false };
  const userId = await registerUser(client, {
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
    name: DEMO_PROFILE.name,
    occupation: DEMO_PROFILE.occupation,
    city: DEMO_PROFILE.city,
    isDemo: true,
  });
  return { userId, created: true };
}

/**
 * Replaces all of a user's financial data with the generated demo dataset.
 * Runs as that user under RLS, in a single transaction.
 */
export async function loadDemoData(tx: Tx, userId: string, anchor: ISODate = demoAnchorDate()) {
  const data = generateDemoData({ anchor });

  await tx.transaction.deleteMany({});
  await tx.transfer.deleteMany({});
  await tx.account.deleteMany({});
  await tx.category.deleteMany({});

  await tx.category.createMany({ data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })) });
  const categories = await tx.category.findMany({ select: { id: true, name: true, kind: true } });
  const categoryId = new Map(categories.map((c) => [`${c.kind}:${c.name}`, c.id]));

  const accountId = {} as Record<AccountKey, string>;
  for (const a of data.accounts) {
    accountId[a.key] = randomUUID();
    await tx.account.create({
      data: {
        id: accountId[a.key],
        userId,
        name: a.name,
        type: a.type,
        institution: a.institution,
        openingBalance: paiseToDecimalString(a.openingBalancePaise),
        color: a.color,
      },
    });
  }

  const transferRows = data.transfers.map((t) => ({
    id: randomUUID(),
    userId,
    fromAccountId: accountId[t.from],
    toAccountId: accountId[t.to],
    amount: paiseToDecimalString(t.amountPaise),
    date: fromISODate(t.date),
    description: t.description,
  }));
  await tx.transfer.createMany({ data: transferRows });

  const legs = transferRows.flatMap((t) => [
    {
      userId,
      accountId: t.fromAccountId,
      transferId: t.id,
      type: "TRANSFER_OUT" as const,
      amount: t.amount,
      date: t.date,
      description: t.description,
      paymentMethod: t.description === "ATM withdrawal" ? ("CASH" as const) : ("BANK_TRANSFER" as const),
    },
    {
      userId,
      accountId: t.toAccountId,
      transferId: t.id,
      type: "TRANSFER_IN" as const,
      amount: t.amount,
      date: t.date,
      description: t.description,
      paymentMethod: t.description === "ATM withdrawal" ? ("CASH" as const) : ("BANK_TRANSFER" as const),
    },
  ]);

  const rows = data.transactions.map((t) => {
    const kind = t.type === "INCOME" ? "INCOME" : "EXPENSE";
    const id = categoryId.get(`${kind}:${t.category}`);
    if (!id) throw new Error(`Demo category missing: ${t.category}`);
    return {
      userId,
      accountId: accountId[t.account],
      categoryId: id,
      type: t.type,
      amount: paiseToDecimalString(t.amountPaise),
      date: fromISODate(t.date),
      description: t.description,
      paymentMethod: t.paymentMethod,
      notes: t.notes ?? null,
    };
  });

  await tx.transaction.createMany({ data: [...rows, ...legs] });

  return {
    range: data.range,
    transactions: rows.length,
    transfers: transferRows.length,
    closingBalancesPaise: data.closingBalancesPaise,
  };
}

/** Creates (if needed) and fully reloads the demo user. Used by `npm run db:seed`. */
export async function seedDemoUser(client: PrismaClient, anchor: ISODate = demoAnchorDate()) {
  const { userId, created } = await ensureDemoUser(client);
  const summary = await withUserOn(
    client,
    userId,
    async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { name: DEMO_PROFILE.name, occupation: DEMO_PROFILE.occupation, city: DEMO_PROFILE.city, isDemo: true },
      });
      return loadDemoData(tx, userId, anchor);
    },
    { timeout: 60_000 },
  );
  return { userId, created, ...summary };
}
