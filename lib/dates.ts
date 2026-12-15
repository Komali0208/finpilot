/**
 * Calendar dates are plain "YYYY-MM-DD" strings (ISO dates) throughout the
 * app. Transactions are stored as PostgreSQL DATE, so no timezone conversion
 * is ever needed; all arithmetic below is done in UTC on purpose.
 */

export type ISODate = string;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isISODate(value: string): value is ISODate {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function toISODate(date: Date): ISODate {
  return date.toISOString().slice(0, 10);
}

export function fromISODate(value: ISODate): Date {
  return new Date(`${value}T00:00:00Z`);
}

/** Today's date in India (IST), the app's home timezone. */
export function todayISO(now: Date = new Date()): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
}

export function addDays(value: ISODate, days: number): ISODate {
  const d = fromISODate(value);
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d);
}

/** Adds calendar months, clamping the day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(value: ISODate, months: number): ISODate {
  const d = fromISODate(value);
  const day = d.getUTCDate();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = daysInMonth(target.getUTCFullYear(), target.getUTCMonth());
  target.setUTCDate(Math.min(day, last));
  return toISODate(target);
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

export function startOfMonth(value: ISODate): ISODate {
  return `${value.slice(0, 7)}-01`;
}

export function endOfMonth(value: ISODate): ISODate {
  const d = fromISODate(value);
  return toISODate(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

/** Inclusive number of calendar days from `from` to `to`. */
export function daysBetweenInclusive(from: ISODate, to: ISODate): number {
  return Math.round((fromISODate(to).getTime() - fromISODate(from).getTime()) / 86_400_000) + 1;
}

/** "2026-03" month key. */
export function monthKey(value: ISODate): string {
  return value.slice(0, 7);
}

/** Every month key from `from` to `to`, inclusive. */
export function monthsInRange(from: ISODate, to: ISODate): string[] {
  const keys: string[] = [];
  let cursor = startOfMonth(from);
  while (cursor <= to) {
    keys.push(monthKey(cursor));
    cursor = addMonths(cursor, 1);
  }
  return keys;
}

/** "Mar 2026" from "2026-03" (or "Mar" when short). */
export function formatMonthKey(key: string, short = false): string {
  const [y, m] = key.split("-");
  const name = MONTHS[Number(m) - 1];
  return short ? name : `${name} ${y}`;
}

/** "14 Mar 2026". */
export function formatDate(value: ISODate): string {
  const [y, m, d] = value.split("-");
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(value: ISODate): number {
  return fromISODate(value).getUTCDay();
}

export function isWeekend(value: ISODate): boolean {
  const d = dayOfWeek(value);
  return d === 0 || d === 6;
}
