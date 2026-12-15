"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTransactionDialog } from "@/components/forms/transaction-dialog";

export function AddTransactionButton({ label = "Add transaction" }: { label?: string }) {
  const { openCreate } = useTransactionDialog();
  return (
    <Button onClick={openCreate}>
      <Plus aria-hidden />
      {label}
    </Button>
  );
}
