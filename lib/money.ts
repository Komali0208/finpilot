/**
 * Money is handled as integer paise everywhere in application code, so sums
 * are exact. PostgreSQL stores NUMERIC(14,2); conversion happens only at the
 * database boundary (toPaise / paiseToDecimalString).
 */

export type Paise = number;

/** Accepts a Prisma Decimal, a numeric string or a number of rupees. */
export function toPaise(value: { toString(): string } | string | number): Paise {
  const s = typeof value === "number" ? value.toFixed(2) : value.toString().trim();
  const match = /^(-)?(\d+)(?:\.(\d{1,2})\d*)?$/.exec(s);
  if (!match) throw new Error(`Not a money amount: ${s}`);
  const [, sign, whole, frac = ""] = match;
  const paise = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return sign ? -paise : paise;
}

/** Paise to the exact decimal string PostgreSQL expects, e.g. 123456 -> "1234.56". */
export function paiseToDecimalString(paise: Paise): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(Math.round(paise));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Parses user input like "1,23,456.50" or "₹ 499" into paise. Null if invalid. */
export function parseAmountInput(input: string): Paise | null {
  const cleaned = input.replace(/[₹,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  return toPaise(cleaned);
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** ₹1,23,456.78 (Indian digit grouping). */
export function formatINR(paise: Paise, options: { whole?: boolean; signed?: boolean } = {}): string {
  const rupees = paise / 100;
  const text = (options.whole ? inrWhole : inr).format(Math.abs(rupees));
  if (paise < 0) return `−${text}`;
  if (options.signed && paise > 0) return `+${text}`;
  return text;
}

/** Compact Indian notation for chart axes: ₹950, ₹12.5K, ₹1.2L, ₹3.4Cr. */
export function formatINRCompact(paise: Paise): string {
  const rupees = Math.abs(paise / 100);
  const sign = paise < 0 ? "−" : "";
  const trim = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  if (rupees >= 1e7) return `${sign}₹${trim(rupees / 1e7)}Cr`;
  if (rupees >= 1e5) return `${sign}₹${trim(rupees / 1e5)}L`;
  if (rupees >= 1e3) return `${sign}₹${trim(rupees / 1e3)}K`;
  return `${sign}₹${Math.round(rupees)}`;
}

export function formatPercent(value: number | null, digits = 1): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}
