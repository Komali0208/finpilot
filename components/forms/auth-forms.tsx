"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/forms/field";
import { apiRequest } from "@/lib/client/api";

function useAfterAuth() {
  const router = useRouter();
  const params = useSearchParams();
  return () => {
    const next = params.get("next");
    // Only same-site relative paths, never "//evil.example".
    const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/overview";
    router.replace(target);
    router.refresh();
  };
}

export function DemoButton() {
  const done = useAfterAuth();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <div className="grid gap-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-10 w-full border-primary/30 bg-accent/60 text-accent-foreground hover:bg-accent"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setError(undefined);
          const res = await apiRequest("POST", "/api/auth/demo");
          if (res.ok) done();
          else {
            setError(res.error);
            setPending(false);
          }
        }}
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
        {pending ? "Opening demo…" : "Explore the demo profile"}
      </Button>
      {error ? (
        <p role="alert" className="text-sm text-negative">
          {error}
        </p>
      ) : (
        <p className="text-center text-xs text-muted-foreground">
          Aditi Rao, a fictional analyst in Bengaluru. 12 months of sample data.
        </p>
      )}
    </div>
  );
}

export function LoginForm() {
  const done = useAfterAuth();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        startTransition(async () => {
          const res = await apiRequest("POST", "/api/auth/login", data);
          if (res.ok) return done();
          setErrors(res.fieldErrors ?? {});
          setFormError(res.fieldErrors ? undefined : res.error);
        });
      }}
    >
      <Field id="email" label="Email" error={errors.email}>
        <Input name="email" type="email" autoComplete="email" required className="h-9" />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <Input name="password" type="password" autoComplete="current-password" required className="h-9" />
      </Field>
      {formError ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-negative">
          {formError}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
        Sign in
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New to FinPilot?{" "}
        <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const done = useAfterAuth();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(e.currentTarget));
        startTransition(async () => {
          const res = await apiRequest("POST", "/api/auth/register", data);
          if (res.ok) return done();
          setErrors(res.fieldErrors ?? {});
          setFormError(res.fieldErrors ? undefined : res.error);
        });
      }}
    >
      <Field id="name" label="Full name" error={errors.name}>
        <Input name="name" autoComplete="name" required className="h-9" />
      </Field>
      <Field id="email" label="Email" error={errors.email}>
        <Input name="email" type="email" autoComplete="email" required className="h-9" />
      </Field>
      <Field id="password" label="Password" error={errors.password} hint="At least 10 characters, with a letter and a number.">
        <Input name="password" type="password" autoComplete="new-password" required className="h-9" />
      </Field>
      <Field id="confirmPassword" label="Confirm password" error={errors.confirmPassword}>
        <Input name="confirmPassword" type="password" autoComplete="new-password" required className="h-9" />
      </Field>
      {formError ? (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-negative">
          {formError}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="h-10" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <ArrowRight aria-hidden />}
        Create account
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}
