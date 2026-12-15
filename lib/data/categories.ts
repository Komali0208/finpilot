import type { CategoryKind } from "@prisma/client";
import { fromISODate, type ISODate } from "@/lib/dates";
import type { Tx } from "@/lib/database/scoped";
import { AppError, notFound } from "@/lib/errors";
import { toPaise, type Paise } from "@/lib/money";
import type { CategoryInput } from "@/lib/validation/schemas";

export interface CategoryRow {
  id: string;
  name: string;
  kind: CategoryKind;
  color: string;
  icon: string;
  transactionCount: number;
  /** Net amount in the selected period: income for income categories, net spend for expense ones. */
  periodAmount: Paise;
}

export async function listCategories(tx: Tx, range?: { from: ISODate; to: ISODate }): Promise<CategoryRow[]> {
  const [categories, counts, period] = await Promise.all([
    tx.category.findMany({ orderBy: [{ kind: "asc" }, { name: "asc" }] }),
    tx.transaction.groupBy({ by: ["categoryId"], _count: true, where: { categoryId: { not: null } } }),
    range
      ? tx.transaction.groupBy({
          by: ["categoryId", "type"],
          _sum: { amount: true },
          where: { categoryId: { not: null }, date: { gte: fromISODate(range.from), lte: fromISODate(range.to) } },
        })
      : Promise.resolve([]),
  ]);
  return categories.map((c) => {
    let amount = 0;
    for (const p of period) {
      if (p.categoryId !== c.id || !p._sum.amount) continue;
      const v = toPaise(p._sum.amount);
      amount += p.type === "REFUND" ? -v : v;
    }
    return {
      id: c.id,
      name: c.name,
      kind: c.kind,
      color: c.color,
      icon: c.icon,
      transactionCount: counts.find((x) => x.categoryId === c.id)?._count ?? 0,
      periodAmount: amount,
    };
  });
}

export async function createCategory(tx: Tx, userId: string, input: CategoryInput) {
  return tx.category.create({ data: { userId, ...input }, select: { id: true } });
}

export async function updateCategory(tx: Tx, id: string, input: CategoryInput) {
  const existing = await tx.category.findUnique({ where: { id }, select: { kind: true } });
  if (!existing) throw notFound("Category");
  if (existing.kind !== input.kind) {
    const used = await tx.transaction.count({ where: { categoryId: id } });
    if (used) throw new AppError(409, "This category has transactions, so its type cannot change.");
  }
  return tx.category.update({ where: { id }, data: input, select: { id: true } });
}

/**
 * Deletes a category. If transactions use it, `reassignTo` (a category of the
 * same kind) is required and those transactions are moved first.
 */
export async function deleteCategory(tx: Tx, id: string, reassignTo?: string | null) {
  const existing = await tx.category.findUnique({ where: { id }, select: { kind: true } });
  if (!existing) throw notFound("Category");
  const used = await tx.transaction.count({ where: { categoryId: id } });
  if (used) {
    if (!reassignTo) {
      throw new AppError(409, `${used} transactions use this category. Choose a category to move them to.`);
    }
    if (reassignTo === id) throw new AppError(422, "Choose a different category.");
    const target = await tx.category.findUnique({ where: { id: reassignTo }, select: { kind: true } });
    if (!target || target.kind !== existing.kind) {
      throw new AppError(422, "Move transactions to a category of the same type.");
    }
    await tx.transaction.updateMany({ where: { categoryId: id }, data: { categoryId: reassignTo } });
  }
  await tx.category.delete({ where: { id } });
}
