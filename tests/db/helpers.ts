import "dotenv/config";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { registerUser } from "@/lib/auth/service";
import { withUserOn, type Tx } from "@/lib/database/scoped";

/** Restricted app role on the test database: exactly what the web app uses. */
export function appClient() {
  return new PrismaClient({ datasources: { db: { url: process.env.TEST_DATABASE_URL! } } });
}

/** Schema owner on the test database (used only to inspect, never by the app). */
export function ownerClient() {
  return new PrismaClient({ datasources: { db: { url: process.env.TEST_MIGRATION_DATABASE_URL! } } });
}

export async function makeUser(client: PrismaClient, name = "Test User") {
  const email = `${name.toLowerCase().replace(/\W+/g, ".")}.${randomUUID().slice(0, 8)}@example.test`;
  const id = await registerUser(client, { email, name, password: "correct-horse-42" });
  return { id, email };
}

export function as<T>(client: PrismaClient, userId: string, fn: (tx: Tx) => Promise<T>) {
  return withUserOn(client, userId, fn);
}

/** Creates an account (opening balance in rupees) and returns its id. */
export async function makeAccount(client: PrismaClient, userId: string, name: string, opening = "0") {
  const acc = await as(client, userId, (tx) =>
    tx.account.create({ data: { userId, name, type: "SAVINGS", openingBalance: opening }, select: { id: true } }),
  );
  return acc.id;
}

export async function categoryId(client: PrismaClient, userId: string, name: string) {
  const c = await as(client, userId, (tx) => tx.category.findFirstOrThrow({ where: { name }, select: { id: true } }));
  return c.id;
}
