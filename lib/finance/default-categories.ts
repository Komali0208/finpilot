import type { CategoryKind } from "@prisma/client";

export interface CategorySeed {
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
}

/** Categories every new FinPilot user starts with. Users can edit them. */
export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { name: "Salary", kind: "INCOME", color: "#05704F", icon: "briefcase" },
  { name: "Freelance", kind: "INCOME", color: "#257DE0", icon: "laptop" },
  { name: "Interest", kind: "INCOME", color: "#6A4CE2", icon: "percent" },
  { name: "Other income", kind: "INCOME", color: "#F2A600", icon: "plus-circle" },

  { name: "Rent", kind: "EXPENSE", color: "#257DE0", icon: "home" },
  { name: "Groceries", kind: "EXPENSE", color: "#00B894", icon: "shopping-basket" },
  { name: "Dining", kind: "EXPENSE", color: "#F47230", icon: "utensils" },
  { name: "Transport", kind: "EXPENSE", color: "#F2A600", icon: "bus" },
  { name: "Utilities", kind: "EXPENSE", color: "#6A4CE2", icon: "plug" },
  { name: "Shopping", kind: "EXPENSE", color: "#EE7FAC", icon: "shopping-bag" },
  { name: "Subscriptions", kind: "EXPENSE", color: "#008A17", icon: "repeat" },
  { name: "Entertainment", kind: "EXPENSE", color: "#EC4647", icon: "clapperboard" },
  { name: "Health", kind: "EXPENSE", color: "#1757AC", icon: "heart-pulse" },
  { name: "Travel", kind: "EXPENSE", color: "#0A7A6A", icon: "plane" },
  { name: "Gifts & festivals", kind: "EXPENSE", color: "#B54708", icon: "gift" },
  { name: "Personal care", kind: "EXPENSE", color: "#9887EF", icon: "sparkles" },
  { name: "Other expense", kind: "EXPENSE", color: "#8A8A8A", icon: "circle" },
];
