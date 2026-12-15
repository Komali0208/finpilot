"use client";

import { createContext, useContext } from "react";
import type { AccountType, CategoryKind } from "@prisma/client";

export interface RefAccount {
  id: string;
  name: string;
  type: AccountType;
  color: string;
  isArchived: boolean;
}

export interface RefCategory {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
}

export interface RefUser {
  name: string;
  email: string;
  isDemo: boolean;
}

interface ReferenceData {
  accounts: RefAccount[];
  categories: RefCategory[];
  user: RefUser;
}

const Ctx = createContext<ReferenceData | null>(null);

/** Accounts, categories and the signed-in user, loaded once in the dashboard layout. */
export function ReferenceDataProvider({ value, children }: { value: ReferenceData; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReferenceData(): ReferenceData {
  const value = useContext(Ctx);
  if (!value) throw new Error("useReferenceData must be used inside the dashboard layout");
  return value;
}
