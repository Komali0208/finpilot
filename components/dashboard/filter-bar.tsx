"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/forms/field";
import { useReferenceData } from "@/components/dashboard/reference-data";

/** Account and category filters shared by Overview and Analytics. Stored in the URL. */
export function FilterBar({ label }: { label: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { accounts, categories } = useReferenceData();
  const account = params.get("account") ?? "";
  const category = params.get("category") ?? "";

  const update = (key: string, value: string) => {
    const sp = new URLSearchParams(params.toString());
    if (value) sp.set(key, value);
    else sp.delete(key);
    router.push(`${pathname}?${sp.toString()}`);
  };

  return (
    <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Filters">
      <span className="mr-1 text-sm text-muted-foreground">
        Showing <span className="font-medium text-foreground">{label}</span>
      </span>
      <label className="sr-only" htmlFor="filter-account">
        Account
      </label>
      <NativeSelect id="filter-account" className="h-8 w-auto min-w-[10rem]" value={account} onChange={(e) => update("account", e.target.value)}>
        <option value="">All accounts</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
            {a.isArchived ? " (archived)" : ""}
          </option>
        ))}
      </NativeSelect>
      <label className="sr-only" htmlFor="filter-category">
        Category
      </label>
      <NativeSelect id="filter-category" className="h-8 w-auto min-w-[10rem]" value={category} onChange={(e) => update("category", e.target.value)}>
        <option value="">All categories</option>
        <optgroup label="Expense">
          {categories.filter((c) => c.kind === "EXPENSE").map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
        <optgroup label="Income">
          {categories.filter((c) => c.kind === "INCOME").map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      </NativeSelect>
      {account || category ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const sp = new URLSearchParams(params.toString());
            sp.delete("account");
            sp.delete("category");
            router.push(`${pathname}?${sp.toString()}`);
          }}
        >
          <X aria-hidden /> Clear filters
        </Button>
      ) : null}
    </div>
  );
}
