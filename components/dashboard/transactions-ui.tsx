"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Loader2, MoreHorizontal, Pencil, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/forms/field";
import { useReferenceData } from "@/components/dashboard/reference-data";
import { useTransactionDialog } from "@/components/forms/transaction-dialog";
import { apiRequest } from "@/lib/client/api";
import type { TransactionRow } from "@/lib/data/transactions";
import { formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

function useParamUpdater() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  return (updates: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(updates)) {
      if (v) sp.set(k, v);
      else sp.delete(k);
    }
    if (!("page" in updates)) sp.delete("page");
    router.push(`${pathname}?${sp.toString()}`);
  };
}

export function TransactionsToolbar() {
  const params = useSearchParams();
  const update = useParamUpdater();
  const { accounts, categories } = useReferenceData();
  const [q, setQ] = useState(params.get("q") ?? "");
  const first = useRef(true);

  // Debounced search.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const handle = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) update({ q: q || null });
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const exportParams = new URLSearchParams(params.toString());
  exportParams.delete("page");
  const active = ["q", "type", "account", "category"].some((k) => params.get(k));

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2" role="search" aria-label="Filter transactions">
      <div className="relative min-w-[14rem] flex-1 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          type="search"
          aria-label="Search descriptions and notes"
          placeholder="Search descriptions and notes"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-9 pl-8"
        />
      </div>
      <NativeSelect aria-label="Type" className="h-9 w-auto" value={params.get("type") ?? ""} onChange={(e) => update({ type: e.target.value || null })}>
        <option value="">All types</option>
        <option value="EXPENSE">Expenses</option>
        <option value="INCOME">Income</option>
        <option value="REFUND">Refunds</option>
        <option value="TRANSFER">Transfers</option>
      </NativeSelect>
      <NativeSelect aria-label="Account" className="h-9 w-auto" value={params.get("account") ?? ""} onChange={(e) => update({ account: e.target.value || null })}>
        <option value="">All accounts</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </NativeSelect>
      <NativeSelect aria-label="Category" className="h-9 w-auto" value={params.get("category") ?? ""} onChange={(e) => update({ category: e.target.value || null })}>
        <option value="">All categories</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
            {c.kind === "INCOME" ? " (income)" : ""}
          </option>
        ))}
      </NativeSelect>
      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setQ("");
            update({ q: null, type: null, account: null, category: null });
          }}
        >
          <X aria-hidden /> Clear
        </Button>
      ) : null}
      <a
        href={`/api/transactions/export?${exportParams.toString()}`}
        className={cn(buttonVariants({ variant: "outline" }), "ml-auto h-9")}
        download
      >
        <Download aria-hidden /> Export CSV
      </a>
    </div>
  );
}

export function SortHeader({ field, label, align = "left" }: { field: "date" | "amount" | "description"; label: string; align?: "left" | "right" }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const sort = params.get("sort") ?? "date";
  const dir = params.get("dir") ?? "desc";
  const active = sort === field;
  const nextDir = active && dir === "desc" ? "asc" : "desc";
  const sp = new URLSearchParams(params.toString());
  sp.set("sort", field);
  sp.set("dir", nextDir);
  sp.delete("page");
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <Link
      href={`${pathname}?${sp.toString()}`}
      className={cn("inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", align === "right" && "flex-row-reverse", active && "text-foreground")}
      aria-label={`Sort by ${label}, ${nextDir === "asc" ? "ascending" : "descending"}`}
    >
      {label}
      <Icon className="size-3.5" aria-hidden />
    </Link>
  );
}

export function RowActions({ row }: { row: TransactionRow }) {
  const { openEdit } = useTransactionDialog();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  const transfer = Boolean(row.transferId);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.description}`} />}>
          <MoreHorizontal aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => openEdit(row)}>
            <Pencil aria-hidden /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => setConfirm(true)}>
            <Trash2 aria-hidden /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Delete this {transfer ? "transfer" : "transaction"}?</DialogTitle>
            <DialogDescription>
              “{row.description}” for {formatINR(row.amount)} will be removed
              {transfer ? " from both accounts" : ""}. Balances and analytics update immediately. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)} disabled={pending}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await apiRequest("DELETE", `/api/transactions/${row.id}`);
                  if (!res.ok) {
                    toast.error(res.error ?? "Could not delete.");
                    return;
                  }
                  toast.success("Transaction deleted");
                  setConfirm(false);
                  router.refresh();
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Pagination({ page, pageCount, total, pageSize }: { page: number; pageCount: number; total: number; pageSize: number }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const href = (p: number) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("page", String(p));
    return `${pathname}?${sp.toString()}`;
  };
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(total, page * pageSize);
  return (
    <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label="Pagination">
      <p className="text-muted-foreground">
        Showing <span className="tabular font-medium text-foreground">{start}–{end}</span> of{" "}
        <span className="tabular font-medium text-foreground">{total}</span>
      </p>
      <div className="flex items-center gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })} rel="prev">
            Previous
          </Link>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Previous
          </Button>
        )}
        <span className="tabular text-muted-foreground">
          Page {page} of {pageCount}
        </span>
        {page < pageCount ? (
          <Link href={href(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })} rel="next">
            Next
          </Link>
        ) : (
          <Button variant="outline" size="sm" disabled>
            Next
          </Button>
        )}
      </div>
    </nav>
  );
}
