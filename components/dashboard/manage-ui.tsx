"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Archive, ArchiveRestore, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { AccountType, CategoryKind } from "@prisma/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/forms/field";
import { apiRequest } from "@/lib/client/api";
import { ACCOUNT_TYPE_LABEL } from "@/lib/labels";
import { paiseToDecimalString } from "@/lib/money";

const SWATCHES = ["#2F5FB8", "#059669", "#E0A100", "#6A4CE2", "#EE7FAC", "#F47230", "#00B894", "#EC4647", "#1757AC", "#8A8A8A"];

function ColorPicker({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div id={id} role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
      {SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value.toUpperCase() === c}
          aria-label={c}
          onClick={() => onChange(c)}
          className="size-7 rounded-full border-2 border-white ring-1 ring-border transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-checked:ring-2 aria-checked:ring-foreground"
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Accounts

export interface EditableAccount {
  id: string;
  name: string;
  type: AccountType;
  institution: string | null;
  openingBalance: number;
  color: string;
  isArchived: boolean;
}

export function AccountDialog({ account, trigger }: { account?: EditableAccount; trigger?: "button" | "menu-item" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => initial(account));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  function initial(a?: EditableAccount) {
    return {
      name: a?.name ?? "",
      type: a?.type ?? ("SAVINGS" as AccountType),
      institution: a?.institution ?? "",
      openingBalance: a ? paiseToDecimalString(a.openingBalance) : "0",
      color: a?.color ?? SWATCHES[0],
    };
  }

  const openDialog = () => {
    setForm(initial(account));
    setErrors({});
    setOpen(true);
  };

  return (
    <>
      {trigger === "menu-item" ? (
        <DropdownMenuItem onClick={openDialog}>
          <Pencil aria-hidden /> Edit
        </DropdownMenuItem>
      ) : (
        <Button onClick={openDialog}>
          <Plus aria-hidden /> Add account
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{account ? "Edit account" : "Add account"}</DialogTitle>
            <DialogDescription>The opening balance is the amount in the account before the first recorded transaction.</DialogDescription>
          </DialogHeader>
          <form
            id="account-form"
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const body = { ...form, institution: form.institution || null };
                const res = account ? await apiRequest("PATCH", `/api/accounts/${account.id}`, body) : await apiRequest("POST", "/api/accounts", body);
                if (!res.ok) {
                  setErrors(res.fieldErrors ?? { form: res.error ?? "Could not save." });
                  return;
                }
                toast.success(account ? "Account updated" : "Account added");
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <Field id="acc-name" label="Account name" error={errors.name}>
              <Input value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="acc-type" label="Type" error={errors.type}>
                <NativeSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AccountType })}>
                  {Object.entries(ACCOUNT_TYPE_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field id="acc-opening" label="Opening balance (₹)" error={errors.openingBalance}>
                <Input inputMode="decimal" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} className="tabular h-9" />
              </Field>
            </div>
            <Field id="acc-institution" label="Bank or provider (optional)" error={errors.institution}>
              <Input value={form.institution} maxLength={80} onChange={(e) => setForm({ ...form, institution: e.target.value })} className="h-9" />
            </Field>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Colour</span>
              <ColorPicker id="acc-color" value={form.color} onChange={(color) => setForm({ ...form, color })} />
            </div>
            {errors.form ? (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-negative">
                {errors.form}
              </p>
            ) : null}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="account-form" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {account ? "Save" : "Add account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AccountActions({ account, transactionCount }: { account: EditableAccount; transactionCount: number }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  const archive = () =>
    startTransition(async () => {
      const res = await apiRequest("PATCH", `/api/accounts/${account.id}`, {
        name: account.name,
        type: account.type,
        institution: account.institution,
        openingBalance: paiseToDecimalString(account.openingBalance),
        color: account.color,
        isArchived: !account.isArchived,
      });
      if (!res.ok) return void toast.error(res.error ?? "Could not update.");
      toast.success(account.isArchived ? "Account restored" : "Account archived");
      router.refresh();
    });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${account.name}`} disabled={pending} />}>
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <AccountDialog account={account} trigger="menu-item" />
          <DropdownMenuItem onClick={archive}>
            {account.isArchived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
            {account.isArchived ? "Restore" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete {account.name}?</DialogTitle>
            <DialogDescription>
              {transactionCount > 0
                ? `This account has ${transactionCount} transactions, so it cannot be deleted. Archive it to hide it from new transactions while keeping its history.`
                : "This account has no transactions. Deleting it cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            {transactionCount === 0 ? (
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await apiRequest("DELETE", `/api/accounts/${account.id}`);
                    if (!res.ok) return void toast.error(res.error ?? "Could not delete.");
                    toast.success("Account deleted");
                    setConfirm(false);
                    router.refresh();
                  })
                }
              >
                Delete
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------
// Categories

export interface EditableCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  transactionCount: number;
}

export function CategoryDialog({ category, trigger }: { category?: EditableCategory; trigger?: "button" | "menu-item" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", kind: "EXPENSE" as CategoryKind, color: SWATCHES[4], icon: "circle" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();

  const openDialog = () => {
    setForm(category ? { name: category.name, kind: category.kind, color: category.color, icon: category.icon } : { name: "", kind: "EXPENSE", color: SWATCHES[4], icon: "circle" });
    setErrors({});
    setOpen(true);
  };

  return (
    <>
      {trigger === "menu-item" ? (
        <DropdownMenuItem onClick={openDialog}>
          <Pencil aria-hidden /> Edit
        </DropdownMenuItem>
      ) : (
        <Button onClick={openDialog}>
          <Plus aria-hidden /> Add category
        </Button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{category ? "Edit category" : "Add category"}</DialogTitle>
            <DialogDescription>Income categories classify money in; expense categories classify spending and refunds.</DialogDescription>
          </DialogHeader>
          <form
            id="category-form"
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = category ? await apiRequest("PATCH", `/api/categories/${category.id}`, form) : await apiRequest("POST", "/api/categories", form);
                if (!res.ok) {
                  setErrors(res.fieldErrors ?? { form: res.error ?? "Could not save." });
                  return;
                }
                toast.success(category ? "Category updated" : "Category added");
                setOpen(false);
                router.refresh();
              });
            }}
          >
            <Field id="cat-name" label="Name" error={errors.name}>
              <Input value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" />
            </Field>
            <Field id="cat-kind" label="Type" error={errors.kind} hint={category && category.transactionCount > 0 ? "Type is locked because transactions use this category." : undefined}>
              <NativeSelect value={form.kind} disabled={Boolean(category && category.transactionCount > 0)} onChange={(e) => setForm({ ...form, kind: e.target.value as CategoryKind })}>
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </NativeSelect>
            </Field>
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">Colour</span>
              <ColorPicker id="cat-color" value={form.color} onChange={(color) => setForm({ ...form, color })} />
            </div>
            {errors.form ? (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-negative">
                {errors.form}
              </p>
            ) : null}
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="category-form" disabled={pending}>
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {category ? "Save" : "Add category"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function CategoryActions({ category, siblings }: { category: EditableCategory; siblings: { id: string; name: string }[] }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [target, setTarget] = useState(siblings[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const used = category.transactionCount > 0;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${category.name}`} />}>
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <CategoryDialog category={category} trigger="menu-item" />
          <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete “{category.name}”?</DialogTitle>
            <DialogDescription>
              {used
                ? `${category.transactionCount} transactions use this category. Choose where to move them before it is deleted.`
                : "No transactions use this category. Deleting it cannot be undone."}
            </DialogDescription>
          </DialogHeader>
          {used ? (
            <Field id={`reassign-${category.id}`} label="Move transactions to">
              <NativeSelect value={target} onChange={(e) => setTarget(e.target.value)}>
                {siblings.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending || (used && !target)}
              onClick={() =>
                startTransition(async () => {
                  const res = await apiRequest("DELETE", `/api/categories/${category.id}${used ? `?reassignTo=${target}` : ""}`);
                  if (!res.ok) return void toast.error(res.error ?? "Could not delete.");
                  toast.success("Category deleted");
                  setConfirm(false);
                  router.refresh();
                })
              }
            >
              {used ? "Move and delete" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
