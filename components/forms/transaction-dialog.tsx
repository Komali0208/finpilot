"use client";

import { createContext, useCallback, useContext, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, NativeSelect } from "@/components/forms/field";
import { useReferenceData } from "@/components/dashboard/reference-data";
import { apiRequest } from "@/lib/client/api";
import { todayISO } from "@/lib/dates";
import { paiseToDecimalString } from "@/lib/money";
import { PAYMENT_METHOD_LABEL } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { TransactionRow } from "@/lib/data/transactions";

type EntryType = "EXPENSE" | "INCOME" | "REFUND" | "TRANSFER";

interface FormState {
  type: EntryType;
  date: string;
  description: string;
  amount: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  paymentMethod: string;
  notes: string;
}

interface DialogApi {
  openCreate: () => void;
  openEdit: (row: TransactionRow) => void;
}

const Ctx = createContext<DialogApi | null>(null);

export function useTransactionDialog() {
  const api = useContext(Ctx);
  if (!api) throw new Error("useTransactionDialog must be used inside TransactionDialogProvider");
  return api;
}

const TYPE_OPTIONS: { value: EntryType; label: string }[] = [
  { value: "EXPENSE", label: "Expense" },
  { value: "INCOME", label: "Income" },
  { value: "REFUND", label: "Refund" },
  { value: "TRANSFER", label: "Transfer" },
];

export function TransactionDialogProvider({ children }: { children: React.ReactNode }) {
  const { accounts, categories } = useReferenceData();
  const router = useRouter();
  const active = useMemo(() => accounts.filter((a) => !a.isArchived), [accounts]);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const blank = useCallback(
    (): FormState => ({
      type: "EXPENSE",
      date: todayISO(),
      description: "",
      amount: "",
      accountId: active[0]?.id ?? "",
      toAccountId: active[1]?.id ?? "",
      categoryId: "",
      paymentMethod: "UPI",
      notes: "",
    }),
    [active],
  );

  const api = useMemo<DialogApi>(
    () => ({
      openCreate() {
        setEditingId(null);
        setForm(blank());
        setErrors({});
        setOpen(true);
      },
      openEdit(row) {
        const transfer = row.type === "TRANSFER_OUT" || row.type === "TRANSFER_IN";
        const fromId = row.type === "TRANSFER_IN" ? row.counterpartyAccountId! : row.accountId;
        const toId = row.type === "TRANSFER_IN" ? row.accountId : (row.counterpartyAccountId ?? "");
        setEditingId(row.id);
        setForm({
          type: transfer ? "TRANSFER" : (row.type as EntryType),
          date: row.date,
          description: row.description,
          amount: paiseToDecimalString(row.amount),
          accountId: fromId,
          toAccountId: toId,
          categoryId: row.categoryId ?? "",
          paymentMethod: row.paymentMethod,
          notes: row.notes ?? "",
        });
        setErrors({});
        setOpen(true);
      },
    }),
    [blank],
  );

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => (f ? { ...f, [key]: value } : f));

  const kind = form?.type === "INCOME" ? "INCOME" : "EXPENSE";
  const categoryOptions = categories.filter((c) => c.kind === kind);

  const submit = () => {
    if (!form) return;
    startTransition(async () => {
      const body = {
        ...form,
        toAccountId: form.type === "TRANSFER" ? form.toAccountId : null,
        categoryId: form.type === "TRANSFER" ? null : form.categoryId || null,
        notes: form.notes || null,
      };
      const res = editingId
        ? await apiRequest("PATCH", `/api/transactions/${editingId}`, body)
        : await apiRequest("POST", "/api/transactions", body);
      if (!res.ok) {
        setErrors(res.fieldErrors ?? { form: res.error ?? "Could not save." });
        return;
      }
      toast.success(editingId ? "Transaction updated" : "Transaction added");
      setOpen(false);
      router.refresh();
    });
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit transaction" : "Add transaction"}</DialogTitle>
            <DialogDescription>
              Transfers move money between your accounts and are not counted as income or spending.
            </DialogDescription>
          </DialogHeader>
          {form ? (
            <form
              id="transaction-form"
              noValidate
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">Type</legend>
                <div role="radiogroup" aria-label="Transaction type" className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1">
                  {TYPE_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      type="button"
                      role="radio"
                      aria-checked={form.type === o.value}
                      onClick={() => {
                        set("type", o.value);
                        if ((o.value === "INCOME") !== (form.type === "INCOME")) set("categoryId", "");
                      }}
                      className={cn(
                        "rounded-md px-2 py-1.5 text-sm font-medium text-muted-foreground transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                        form.type === o.value && "bg-card text-foreground shadow-sm",
                      )}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="tx-amount" label="Amount (₹)" error={errors.amount}>
                  <Input
                    inputMode="decimal"
                    placeholder="0.00"
                    value={form.amount}
                    onChange={(e) => set("amount", e.target.value)}
                    className="h-9 tabular"
                  />
                </Field>
                <Field id="tx-date" label="Date" error={errors.date}>
                  <Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className="h-9" />
                </Field>
              </div>

              <Field id="tx-description" label="Description" error={errors.description}>
                <Input
                  value={form.description}
                  maxLength={160}
                  placeholder={form.type === "TRANSFER" ? "e.g. Monthly savings transfer" : "e.g. Swiggy order"}
                  onChange={(e) => set("description", e.target.value)}
                  className="h-9"
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="tx-account" label={form.type === "TRANSFER" ? "From account" : "Account"} error={errors.accountId}>
                  <NativeSelect value={form.accountId} onChange={(e) => set("accountId", e.target.value)}>
                    <option value="" disabled>
                      Choose an account
                    </option>
                    {active.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </NativeSelect>
                </Field>
                {form.type === "TRANSFER" ? (
                  <Field id="tx-to-account" label="To account" error={errors.toAccountId}>
                    <NativeSelect value={form.toAccountId} onChange={(e) => set("toAccountId", e.target.value)}>
                      <option value="" disabled>
                        Choose an account
                      </option>
                      {active.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                ) : (
                  <Field id="tx-category" label="Category" error={errors.categoryId}>
                    <NativeSelect value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                      <option value="" disabled>
                        Choose a category
                      </option>
                      {categoryOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                )}
              </div>

              <Field id="tx-method" label="Payment method" error={errors.paymentMethod}>
                <NativeSelect value={form.paymentMethod} onChange={(e) => set("paymentMethod", e.target.value)}>
                  {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </NativeSelect>
              </Field>

              <Field id="tx-notes" label="Notes (optional)" error={errors.notes}>
                <Textarea rows={2} maxLength={500} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
              </Field>

              {errors.form ? (
                <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-negative">
                  {errors.form}
                </p>
              ) : null}
            </form>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" form="transaction-form" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {editingId ? "Save changes" : "Add transaction"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}
