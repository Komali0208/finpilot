"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/forms/field";
import { apiRequest } from "@/lib/client/api";
import { RANGE_PRESETS, type RangePreset } from "@/lib/filters";

export function ProfileForm({ initial }: { initial: { name: string; occupation: string | null; city: string | null } }) {
  const router = useRouter();
  const [form, setForm] = useState({ name: initial.name, occupation: initial.occupation ?? "", city: initial.city ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await apiRequest("PATCH", "/api/settings/profile", form);
          if (!res.ok) return void setErrors(res.fieldErrors ?? { form: res.error ?? "Could not save." });
          setErrors({});
          toast.success("Profile saved");
          router.refresh();
        });
      }}
    >
      <Field id="profile-name" label="Name" error={errors.name}>
        <Input value={form.name} maxLength={80} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-9" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="profile-occupation" label="Occupation" error={errors.occupation}>
          <Input value={form.occupation} maxLength={80} onChange={(e) => setForm({ ...form, occupation: e.target.value })} className="h-9" />
        </Field>
        <Field id="profile-city" label="City" error={errors.city}>
          <Input value={form.city} maxLength={80} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-9" />
        </Field>
      </div>
      {errors.form ? <p className="text-sm text-negative">{errors.form}</p> : null}
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Save profile
        </Button>
      </div>
    </form>
  );
}

export function PreferencesForm({ defaultRange }: { defaultRange: RangePreset }) {
  const router = useRouter();
  const [value, setValue] = useState(defaultRange);
  return (
    <div className="grid gap-4">
      <Field id="pref-range" label="Default date range" hint="Used whenever a page opens without a range in its address.">
        <NativeSelect
          className="sm:max-w-xs"
          value={value}
          onChange={(e) => {
            const next = e.target.value as RangePreset;
            setValue(next);
            document.cookie = `fp_default_range=${next}; path=/; max-age=31536000; samesite=lax`;
            toast.success("Default range saved");
            router.refresh();
          }}
        >
          {RANGE_PRESETS.filter((p) => p.id !== "custom").map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <p className="text-xs text-muted-foreground">Currency: Indian rupee (₹), with Indian digit grouping (₹1,23,456.00).</p>
    </div>
  );
}

export function DemoReset() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <RotateCcw aria-hidden /> Reset demo data
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reset the demo profile?</DialogTitle>
            <DialogDescription>
              All accounts, categories and transactions of this demo profile are replaced with a fresh copy of the generated dataset,
              ending today. Changes you made in the demo will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await apiRequest<{ transactions: number }>("POST", "/api/settings/demo-reset");
                  if (!res.ok) return void toast.error(res.error ?? "Reset failed.");
                  toast.success(`Demo data restored (${res.data?.transactions} transactions)`);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" aria-hidden /> : <RotateCcw aria-hidden />}
              Reset
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
