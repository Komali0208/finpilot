import { z } from "zod";
import { addDays, isISODate, todayISO } from "@/lib/dates";
import { parseAmountInput } from "@/lib/money";

export const ACCOUNT_TYPES = ["SALARY", "SAVINGS", "CURRENT", "CASH", "WALLET", "CREDIT_CARD"] as const;
export const PAYMENT_METHODS = [
  "UPI",
  "DEBIT_CARD",
  "CREDIT_CARD",
  "NET_BANKING",
  "BANK_TRANSFER",
  "AUTO_DEBIT",
  "CASH",
  "WALLET",
] as const;
/** What a user can create. TRANSFER becomes a transfers row plus two legs. */
export const ENTRY_TYPES = ["EXPENSE", "INCOME", "REFUND", "TRANSFER"] as const;
export const TRANSACTION_TYPES = ["INCOME", "EXPENSE", "REFUND", "TRANSFER_OUT", "TRANSFER_IN"] as const;

const MAX_AMOUNT_PAISE = 100_000_000 * 100; // ₹10 crore, matches the database CHECK

const uuid = z.string().uuid("Choose a valid option.");
const isoDate = z.string().refine(isISODate, "Enter a valid date.");
const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a hex colour like #059669.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

/** Amount in rupees as typed ("1,250.50") or a number; output is paise. */
export const amountPaise = (opts: { allowNegative?: boolean; allowZero?: boolean } = {}) =>
  z.union([z.string(), z.number()]).transform((raw, ctx) => {
    const text = String(raw).trim();
    const negative = opts.allowNegative && text.startsWith("-");
    const paise = parseAmountInput(negative ? text.slice(1) : text);
    if (paise === null) {
      ctx.addIssue({ code: "custom", message: "Enter an amount like 1250 or 1,250.50." });
      return z.NEVER;
    }
    if (!opts.allowZero && paise === 0) {
      ctx.addIssue({ code: "custom", message: "Amount must be greater than zero." });
      return z.NEVER;
    }
    if (paise > MAX_AMOUNT_PAISE) {
      ctx.addIssue({ code: "custom", message: "Amount is too large." });
      return z.NEVER;
    }
    return negative ? -paise : paise;
  });

export const transactionInput = z
  .object({
    type: z.enum(ENTRY_TYPES),
    date: isoDate,
    description: z.string().trim().min(1, "Add a short description.").max(160, "Keep it under 160 characters."),
    amount: amountPaise(),
    accountId: uuid,
    toAccountId: uuid.optional().nullable(),
    categoryId: uuid.optional().nullable(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: optionalText(500),
  })
  .superRefine((value, ctx) => {
    if (value.date < "2000-01-01" || value.date > addDays(todayISO(), 366)) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "Date must be between 2000 and one year from today." });
    }
    if (value.type === "TRANSFER") {
      if (!value.toAccountId) ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Choose the destination account." });
      else if (value.toAccountId === value.accountId)
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Choose two different accounts." });
    } else if (!value.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Choose a category." });
    }
  });
export type TransactionInput = z.infer<typeof transactionInput>;

export const accountInput = z.object({
  name: z.string().trim().min(1, "Name the account.").max(60),
  type: z.enum(ACCOUNT_TYPES),
  institution: optionalText(80),
  openingBalance: amountPaise({ allowNegative: true, allowZero: true }),
  color: hexColor,
  isArchived: z.boolean().optional(),
});
export type AccountInput = z.infer<typeof accountInput>;

export const categoryInput = z.object({
  name: z.string().trim().min(1, "Name the category.").max(40),
  kind: z.enum(["INCOME", "EXPENSE"]),
  color: hexColor,
  icon: z.string().trim().min(1).max(32).default("circle"),
});
export type CategoryInput = z.infer<typeof categoryInput>;

export const registerInput = z
  .object({
    name: z.string().trim().min(1, "Enter your name.").max(80),
    email: z.string().trim().toLowerCase().email("Enter a valid email address.").max(254),
    password: z
      .string()
      .min(10, "Use at least 10 characters.")
      .max(128, "Use at most 128 characters.")
      .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Include at least one letter and one number."),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match." });

export const loginInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password.").max(128),
});

export const profileInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
  occupation: optionalText(80),
  city: optionalText(80),
});

export const transactionQuery = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  type: z.enum([...ENTRY_TYPES, "ALL"]).optional().catch(undefined),
  account: uuid.optional().catch(undefined),
  category: uuid.optional().catch(undefined),
  from: isoDate.optional().catch(undefined),
  to: isoDate.optional().catch(undefined),
  sort: z.enum(["date", "amount", "description"]).optional().catch(undefined),
  dir: z.enum(["asc", "desc"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).optional().catch(undefined),
  pageSize: z.coerce.number().int().min(5).max(100).optional().catch(undefined),
});
export type TransactionQuery = z.infer<typeof transactionQuery>;
