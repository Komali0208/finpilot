import type { AccountType, PaymentMethod, TransactionType } from "@prisma/client";

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  UPI: "UPI",
  DEBIT_CARD: "Debit card",
  CREDIT_CARD: "Credit card",
  NET_BANKING: "Net banking",
  BANK_TRANSFER: "Bank transfer",
  AUTO_DEBIT: "Auto-debit",
  CASH: "Cash",
  WALLET: "Wallet",
};

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  SALARY: "Salary account",
  SAVINGS: "Savings account",
  CURRENT: "Current account",
  CASH: "Cash",
  WALLET: "Digital wallet",
  CREDIT_CARD: "Credit card",
};

export const TRANSACTION_TYPE_LABEL: Record<TransactionType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  REFUND: "Refund",
  TRANSFER_OUT: "Transfer",
  TRANSFER_IN: "Transfer",
};
