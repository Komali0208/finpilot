"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { CalendarRange, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { NativeSelect } from "@/components/forms/field";
import { useTransactionDialog } from "@/components/forms/transaction-dialog";
import { RANGE_PRESETS, type RangePreset } from "@/lib/filters";

/** Pages whose content depends on the global date range. */
const RANGE_PAGES = ["/overview", "/transactions", "/analytics", "/categories"];

export function TopBar({ defaultPreset }: { defaultPreset: RangePreset }) {
  const pathname = usePathname();
  const { openCreate } = useTransactionDialog();
  const params = useSearchParams();
  const showRange = RANGE_PAGES.some((p) => pathname.startsWith(p));

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/75 sm:px-5">
      <SidebarTrigger className="-ml-1" aria-label="Toggle sidebar" />
      <div className="ml-auto flex items-center gap-2">
        {showRange ? <DateRangeControl key={params.toString()} defaultPreset={defaultPreset} /> : null}
        <Button onClick={openCreate} className="h-9 px-3" aria-label="Add transaction">
          <Plus aria-hidden />
          <span className="hidden sm:inline">Add transaction</span>
        </Button>
      </div>
    </header>
  );
}

export function DateRangeControl({ defaultPreset }: { defaultPreset: RangePreset }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const current = (params.get("range") as RangePreset | null) ?? defaultPreset;
  const [preset, setPreset] = useState<RangePreset>(current);
  const [from, setFrom] = useState(params.get("from") ?? "");
  const [to, setTo] = useState(params.get("to") ?? "");

  const navigate = (next: RangePreset, range?: { from: string; to: string }) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("range", next);
    sp.delete("page");
    if (range) {
      sp.set("from", range.from);
      sp.set("to", range.to);
    } else {
      sp.delete("from");
      sp.delete("to");
    }
    router.push(`${pathname}?${sp.toString()}`);
  };

  return (
    <div className="flex items-center gap-1.5">
      <label htmlFor="range-select" className="sr-only">
        Date range
      </label>
      <div className="relative">
        <CalendarRange className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <NativeSelect
          id="range-select"
          className="w-[11.5rem] pl-8"
          value={preset}
          onChange={(e) => {
            const value = e.target.value as RangePreset;
            setPreset(value);
            if (value !== "custom") navigate(value);
          }}
        >
          {RANGE_PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </NativeSelect>
      </div>
      {preset === "custom" ? (
        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (from && to && from <= to) navigate("custom", { from, to });
          }}
        >
          <Input type="date" aria-label="From date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="h-9 w-[9.5rem]" />
          <Input type="date" aria-label="To date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="h-9 w-[9.5rem]" />
          <Button type="submit" variant="outline" className="h-9" disabled={!from || !to || from > to}>
            Apply
          </Button>
        </form>
      ) : null}
    </div>
  );
}
