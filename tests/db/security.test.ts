import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSession, deleteSession, emailExists, EmailTakenError, registerUser, resolveSession, verifyCredentials } from "@/lib/auth/service";
import { hashSessionToken } from "@/lib/auth/tokens";
import { createEntry } from "@/lib/data/transactions";
import { appClient, as, categoryId, makeAccount, makeUser } from "./helpers";

let db: PrismaClient;
let alice: { id: string; email: string };
let bob: { id: string; email: string };
let aliceAccount: string;
let aliceTxn: string;
let aliceFood: string;

beforeAll(async () => {
  db = appClient();
  await db.$connect();
  alice = await makeUser(db, "Alice");
  bob = await makeUser(db, "Bob");
  aliceAccount = await makeAccount(db, alice.id, "Alice Savings", "1000");
  aliceFood = await categoryId(db, alice.id, "Groceries");
  aliceTxn = await as(db, alice.id, (tx) =>
    createEntry(tx, alice.id, {
      type: "EXPENSE",
      date: "2026-05-01",
      description: "BigBasket",
      amount: 250_00,
      accountId: aliceAccount,
      categoryId: aliceFood,
      toAccountId: null,
      paymentMethod: "UPI",
      notes: null,
    }),
  );
});

afterAll(async () => {
  await db.$disconnect();
});

describe("the application database role", () => {
  it("is not a superuser, cannot bypass RLS and owns no tables", async () => {
    const [role] = await db.$queryRaw<{ rolsuper: boolean; rolbypassrls: boolean; owned: bigint }[]>`
      SELECT r.rolsuper, r.rolbypassrls,
             (SELECT count(*) FROM pg_tables t WHERE t.schemaname = 'public' AND t.tableowner = current_user) AS owned
      FROM pg_roles r WHERE r.rolname = current_user`;
    expect(role.rolsuper).toBe(false);
    expect(role.rolbypassrls).toBe(false);
    expect(Number(role.owned)).toBe(0);
  });

  it("has row-level security enabled on every application table", async () => {
    const rows = await db.$queryRaw<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }[]>`
      SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class
      WHERE relname IN ('users','sessions','accounts','categories','transactions','transfers') ORDER BY relname`;
    expect(rows).toHaveLength(6);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    for (const name of ["accounts", "categories", "transactions", "transfers"]) {
      expect(rows.find((r) => r.relname === name)!.relforcerowsecurity).toBe(true);
    }
  });

  it("sees nothing at all without a user identity", async () => {
    expect(await db.transaction.count()).toBe(0);
    expect(await db.account.count()).toBe(0);
    expect(await db.category.count()).toBe(0);
    expect(await db.user.count()).toBe(0);
    expect(await db.session.count()).toBe(0);
  });

  it("cannot switch row security off", async () => {
    await expect(
      db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL row_security = off");
        await tx.transaction.count();
      }),
    ).rejects.toThrow(/row-level security|row security/i);
  });

  it("cannot reach the migrations table", async () => {
    await expect(db.$queryRawUnsafe("SELECT count(*) FROM _prisma_migrations")).rejects.toThrow(/permission denied/i);
  });
});

describe("cross-user isolation", () => {
  it("shows each user only their own rows", async () => {
    const asAlice = await as(db, alice.id, (tx) => Promise.all([tx.transaction.count(), tx.account.count(), tx.user.count()]));
    const asBob = await as(db, bob.id, (tx) => Promise.all([tx.transaction.count(), tx.account.count(), tx.user.count()]));
    expect(asAlice).toEqual([1, 1, 1]);
    expect(asBob).toEqual([0, 0, 1]);
  });

  it("returns nothing when Bob asks for Alice's records by id", async () => {
    const found = await as(db, bob.id, (tx) =>
      Promise.all([
        tx.transaction.findUnique({ where: { id: aliceTxn } }),
        tx.account.findUnique({ where: { id: aliceAccount } }),
        tx.user.findUnique({ where: { id: alice.id } }),
        tx.$queryRaw<unknown[]>`SELECT * FROM transactions WHERE id = ${aliceTxn}::uuid`,
      ]),
    );
    expect(found).toEqual([null, null, null, []]);
  });

  it("prevents Bob from updating or deleting Alice's rows", async () => {
    const updated = await as(db, bob.id, (tx) => tx.transaction.updateMany({ where: { id: aliceTxn }, data: { description: "hacked" } }));
    const deleted = await as(db, bob.id, (tx) => tx.account.deleteMany({ where: { id: aliceAccount } }));
    const raw = await as(db, bob.id, (tx) => tx.$executeRaw`UPDATE transactions SET amount = 1 WHERE id = ${aliceTxn}::uuid`);
    expect([updated.count, deleted.count, raw]).toEqual([0, 0, 0]);
    const still = await as(db, alice.id, (tx) => tx.transaction.findUniqueOrThrow({ where: { id: aliceTxn } }));
    expect(still.description).toBe("BigBasket");
    expect(still.amount.toString()).toBe("250");
  });

  it("prevents Bob from inserting rows owned by Alice", async () => {
    await expect(
      as(db, bob.id, (tx) => tx.account.create({ data: { userId: alice.id, name: "Planted", type: "CASH" } })),
    ).rejects.toThrow(/row-level security/i);
  });

  it("prevents Bob from booking a transaction against Alice's account", async () => {
    const bobGroceries = await categoryId(db, bob.id, "Groceries");
    // Through the application layer: rejected as an unknown account.
    await expect(
      as(db, bob.id, (tx) =>
        createEntry(tx, bob.id, {
          type: "EXPENSE", date: "2026-05-02", description: "x", amount: 100, accountId: aliceAccount,
          categoryId: bobGroceries, toAccountId: null, paymentMethod: "UPI", notes: null,
        }),
      ),
    ).rejects.toThrow(/Choose one of your accounts/);
    // Straight at the database: the composite ownership foreign key refuses it.
    await expect(
      as(db, bob.id, (tx) =>
        tx.transaction.create({
          data: { userId: bob.id, accountId: aliceAccount, categoryId: bobGroceries, type: "EXPENSE", amount: "1", date: new Date("2026-05-02"), description: "x", paymentMethod: "UPI" },
        }),
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it("cannot move a row to another owner", async () => {
    const moved = await as(db, alice.id, (tx) => tx.$executeRaw`UPDATE accounts SET user_id = ${bob.id}::uuid WHERE id = ${aliceAccount}::uuid`).catch((e: Error) => e);
    expect(moved).toBeInstanceOf(Error);
  });

  it("does not leak identity between transactions on a pooled connection", async () => {
    await as(db, alice.id, (tx) => tx.account.count());
    expect(await db.account.count()).toBe(0);
  });
});

describe("authentication", () => {
  it("registers users with default categories and rejects duplicate emails", async () => {
    const cats = await as(db, alice.id, (tx) => tx.category.count());
    expect(cats).toBeGreaterThan(10);
    expect(await emailExists(db, alice.email.toUpperCase())).toBe(true);
    await expect(registerUser(db, { email: alice.email, name: "Dup", password: "another-pass-9" })).rejects.toBeInstanceOf(EmailTakenError);
  });

  it("verifies credentials", async () => {
    expect(await verifyCredentials(db, alice.email, "correct-horse-42")).toBe(alice.id);
    expect(await verifyCredentials(db, alice.email, "wrong-password-1")).toBeNull();
    expect(await verifyCredentials(db, "nobody@example.test", "correct-horse-42")).toBeNull();
  });

  it("creates, resolves and deletes sessions, storing only the token hash", async () => {
    const { token } = await createSession(db, alice.id, "vitest");
    expect(await resolveSession(db, token)).toBe(alice.id);
    const stored = await as(db, alice.id, (tx) => tx.session.findMany({ select: { id: true } }));
    expect(stored.map((s) => s.id)).toContain(hashSessionToken(token));
    expect(stored.map((s) => s.id)).not.toContain(token);
    await deleteSession(db, token);
    expect(await resolveSession(db, token)).toBeNull();
    expect(await resolveSession(db, "made-up-token")).toBeNull();
  });

  it("ignores expired sessions", async () => {
    const id = hashSessionToken(`expired-${randomUUID()}`);
    await as(db, alice.id, (tx) =>
      tx.session.create({ data: { id, userId: alice.id, createdAt: new Date(Date.now() - 2 * 86_400_000), expiresAt: new Date(Date.now() - 86_400_000) } }),
    );
    const rows = await db.$queryRaw<{ user_id: string | null }[]>`SELECT auth_session_user(${id}) AS user_id`;
    expect(rows[0].user_id).toBeNull();
  });
});
