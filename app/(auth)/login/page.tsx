import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoButton, LoginForm } from "@/components/forms/auth-forms";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        <p className="text-sm text-muted-foreground">Welcome back. Pick up where your numbers left off.</p>
      </div>
      <Suspense>
        <DemoButton />
        <div className="relative my-1 text-center text-xs text-muted-foreground before:absolute before:inset-x-0 before:top-1/2 before:h-px before:bg-border">
          <span className="relative bg-background px-3">or sign in with email</span>
        </div>
        <LoginForm />
      </Suspense>
    </div>
  );
}
