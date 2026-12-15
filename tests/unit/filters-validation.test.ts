import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { hashSessionToken } from "@/lib/auth/tokens";
import { csvCell, toCsv, type TransactionRow } from "@/lib/data/transactions";
import { filtersToSearch, parseFilters } from "@/lib/filters";
import { accountInput, registerInput, transactionInput } from "@/lib/validation/schemas";

const TODAY = "2026-12-15";
const ID1 = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

describe("parseFilters", () => {
  it("defaults to the last six months compared with the six before", () => {
    const f = parseFilters({}, TODAY);
    expect(f.preset).toBe("6m");
    expect(f.range).toEqual({ from: "2026-07-01", to: TODAY });
    expect(f.previous).toEqual({ from: "2026-01-01", to: "2026-06-15" });
  });

  it("resolves every preset", () => {
    expect(parseFilters({ range: "this-month" }, TODAY).range).toEqual({ from: "2026-12-01", to: TODAY });
    expect(parseFilters({ range: "last-month" }, TODAY).range).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(parseFilters({ range: "last-month" }, TODAY).previous).toEqual({ from: "2026-10-01", to: "2026-10-30" });
    expect(parseFilters({ range: "12m" }, TODAY).range.from).toBe("2026-01-01");
    expect(parseFilters({ range: "ytd" }, TODAY).previous).toEqual({ from: "2025-01-01", to: "2025-12-15" });
  });

  it("accepts a valid custom range and rejects bad input safely", () => {
    const ok = parseFilters({ range: "custom", from: "2026-03-01", to: "2026-03-31" }, TODAY);
    expect(ok.range).toEqual({ from: "2026-03-01", to: "2026-03-31" });
    expect(ok.previous).toEqual({ from: "2026-01-29", to: "2026-02-28" });
    expect(parseFilters({ range: "custom", from: "2026-04-01", to: "2026-03-01" }, TODAY).preset).toBe("6m");
    expect(parseFilters({ range: "nonsense", account: "not-a-uuid" }, TODAY)).toMatchObject({ preset: "6m", accountId: null });
  });

  it("round-trips filters to a query string", () => {
    const f = parseFilters({ range: "3m", account: ID1 }, TODAY);
    expect(filtersToSearch(f, { page: "2" })).toBe(`range=3m&account=${ID1}&page=2`);
  });
});

describe("transactionInput", () => {
  const base = { type: "EXPENSE", date: "2026-05-01", description: "Swiggy", amount: "1,250.50", accountId: ID1, categoryId: ID2, paymentMethod: "UPI" };

  it("parses amounts into paise", () => {
    expect(transactionInput.parse(base).amount).toBe(125050);
  });

  it("requires a category for non-transfers", () => {
    const r = transactionInput.safeParse({ ...base, categoryId: null });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["categoryId"]);
  });

  it("requires two different accounts for a transfer", () => {
    expect(transactionInput.safeParse({ ...base, type: "TRANSFER", categoryId: null }).success).toBe(false);
    expect(transactionInput.safeParse({ ...base, type: "TRANSFER", toAccountId: ID1 }).success).toBe(false);
    expect(transactionInput.safeParse({ ...base, type: "TRANSFER", toAccountId: ID2, categoryId: null }).success).toBe(true);
  });

  it("rejects zero, negative and malformed amounts and bad dates", () => {
    for (const amount of ["0", "-10", "12.345", "", "abc"]) {
      expect(transactionInput.safeParse({ ...base, amount }).success).toBe(false);
    }
    expect(transactionInput.safeParse({ ...base, date: "2026-02-30" }).success).toBe(false);
    expect(transactionInput.safeParse({ ...base, date: "1999-12-31" }).success).toBe(false);
  });

  it("allows negative opening balances for accounts", () => {
    expect(accountInput.parse({ name: "Card", type: "CREDIT_CARD", openingBalance: "-4500", color: "#2F5FB8" }).openingBalance).toBe(-450000);
  });

  it("enforces password rules and matching confirmation", () => {
    const ok = { name: "A", email: "A@Example.com", password: "abcdefgh12", confirmPassword: "abcdefgh12" };
    expect(registerInput.parse(ok).email).toBe("a@example.com");
    expect(registerInput.safeParse({ ...ok, password: "short1", confirmPassword: "short1" }).success).toBe(false);
    expect(registerInput.safeParse({ ...ok, password: "lettersonlyhere", confirmPassword: "lettersonlyhere" }).success).toBe(false);
    expect(registerInput.safeParse({ ...ok, confirmPassword: "different12" }).success).toBe(false);
  });
});

describe("CSV export", () => {
  it("quotes fields and neutralises spreadsheet formulas", () => {
    expect(csvCell('Dinner, "Toit"')).toBe('"Dinner, ""Toit"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-150.00")).toBe("-150.00");
    expect(csvCell(null)).toBe("");
  });

  it("writes a header and signed amounts", () => {
    const row: TransactionRow = {
      id: "x", date: "2026-01-02", description: "Rent", type: "EXPENSE", amount: 1_500_000, signedAmount: -1_500_000,
      paymentMethod: "NET_BANKING", notes: null, accountId: "a", accountName: "Salary", categoryId: "c", categoryName: "Rent",
      categoryColor: "#000000", transferId: null, counterpartyAccountId: null, counterpartyAccountName: null,
    };
    const lines = toCsv([row]).replace(/^﻿/, "").trim().split("\r\n");
    expect(lines[0]).toBe("Date,Description,Type,Amount (INR),Signed amount (INR),Category,Account,Transfer counterparty,Payment method,Notes");
    expect(lines[1]).toBe("2026-01-02,Rent,Expense,15000.00,-15000.00,Rent,Salary,,NET_BANKING,");
  });
});

describe("password hashing and session tokens", () => {
  it("verifies the right password only", async () => {
    const hash = await hashPassword("correct-horse-42");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct-horse-42", hash)).toBe(true);
    expect(await verifyPassword("wrong-horse-42", hash)).toBe(false);
    expect(await verifyPassword("x", "not-a-hash")).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashPassword("same-password-1")).not.toBe(await hashPassword("same-password-1"));
  });

  it("stores session tokens as SHA-256 hex", () => {
    expect(hashSessionToken("abc")).toMatch(/^[0-9a-f]{64}$/);
  });
});
