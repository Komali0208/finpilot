import type { CategoryKind } from "@prisma/client";

export interface CategorySeed {
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
}

/** Categories every new FinPilot user starts with. Users can edit them. */
export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { name: "Salary", kind: "INCOME", color: "#047857", icon: "briefcase" },
  { name: "Freelance", kind: "INCOME", color: "#0D9488", icon: "laptop" },
  { name: "Interest", kind: "INCOME", color: "#0891B2", icon: "percent" },
  { name: "Other income", kind: "INCOME", color: "#4D7C0F", icon: "plus-circle" },

  { name: "Rent", kind: "EXPENSE", color: "#1E3A8A", icon: "home" },
  { name: "Groceries", kind: "EXPENSE", color: "#059669", icon: "shopping-basket" },
  { name: "Dining", kind: "EXPENSE", color: "#D97706", icon: "utensils" },
  { name: "Transport", kind: "EXPENSE", color: "#2563EB", icon: "bus" },
  { name: "Utilities", kind: "EXPENSE", color: "#0EA5E9", icon: "plug" },
  { name: "Shopping", kind: "EXPENSE", color: "#DB2777", icon: "shopping-bag" },
  { name: "Subscriptions", kind: "EXPENSE", color: "#7C3AED", icon: "repeat" },
  { name: "Entertainment", kind: "EXPENSE", color: "#C026D3", icon: "clapperboard" },
  { name: "Health", kind: "EXPENSE", color: "#DC2626", icon: "heart-pulse" },
  { name: "Travel", kind: "EXPENSE", color: "#0F766E", icon: "plane" },
  { name: "Gifts & festivals", kind: "EXPENSE", color: "#EA580C", icon: "gift" },
  { name: "Personal care", kind: "EXPENSE", color: "#9333EA", icon: "sparkles" },
  { name: "Other expense", kind: "EXPENSE", color: "#64748B", icon: "circle" },
];
