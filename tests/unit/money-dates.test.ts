import { describe, expect, it } from "vitest";
import {
  addMonths,
  daysBetweenInclusive,
  endOfMonth,
  isISODate,
  monthsInRange,
  todayISO,
} from "@/lib/dates";
import { formatINR, formatINRCompact, paiseToDecimalString, parseAmountInput, toPaise } from "@/lib/money";

describe("money", () => {
  it("converts decimals to integer paise exactly", () => {
    expect(toPaise("1234.56")).toBe(123456);
    expect(toPaise("0.1")).toBe(10);
    expect(toPaise("-15")).toBe(-1500);
    expect(toPaise(0.1 + 0.2)).toBe(30); // float noise is removed
    expect(toPaise({ toString: () => "68500.00" })).toBe(6850000);
  });

  it("round-trips paise to PostgreSQL decimal strings", () => {
    for (const p of [0, 5, 99, 100, 123456, -250, 1_000_000_000]) {
      expect(toPaise(paiseToDecimalString(p))).toBe(p);
    }
    expect(paiseToDecimalString(-5)).toBe("-0.05");
  });

  it("parses user-entered amounts with Indian grouping and a rupee sign", () => {
    expect(parseAmountInput("1,23,456.50")).toBe(12345650);
    expect(parseAmountInput("₹ 499")).toBe(49900);
    expect(parseAmountInput("12.345")).toBeNull();
    expect(parseAmountInput("-5")).toBeNull();
    expect(parseAmountInput("abc")).toBeNull();
  });

  it("formats INR with Indian digit grouping", () => {
    expect(formatINR(12345678)).toBe("₹1,23,456.78");
    expect(formatINR(-50000, { whole: true })).toBe("−₹500");
    expect(formatINR(150000, { signed: true, whole: true })).toBe("+₹1,500");
  });

  it("formats compact Indian units", () => {
    expect(formatINRCompact(95000)).toBe("₹950");
    expect(formatINRCompact(4_520_000)).toBe("₹45.2K");
    expect(formatINRCompact(12_000_000)).toBe("₹1.2L");
    expect(formatINRCompact(3_400_000_000)).toBe("₹3.4Cr");
  });
});

describe("dates", () => {
  it("validates ISO calendar dates", () => {
    expect(isISODate("2026-02-28")).toBe(true);
    expect(isISODate("2026-02-30")).toBe(false);
    expect(isISODate("26-02-01")).toBe(false);
  });

  it("adds months with end-of-month clamping", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-03-15", -6)).toBe("2025-09-15");
    expect(endOfMonth("2026-02-10")).toBe("2026-02-28");
  });

  it("counts calendar days inclusively and lists months", () => {
    expect(daysBetweenInclusive("2026-01-01", "2026-01-31")).toBe(31);
    expect(daysBetweenInclusive("2026-03-01", "2026-03-01")).toBe(1);
    expect(monthsInRange("2025-11-15", "2026-02-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("uses Indian time for today", () => {
    // 20:00 UTC on 31 Dec is already 1 Jan in IST.
    expect(todayISO(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
  });
});
