import { prisma } from '../../db/prisma.js';
import type { TxClient } from '../../db/transaction.js';
import type { Prisma } from '../../generated/prisma/client.js';

const CATALOGUE_ORDER = [{ order: 'asc' as const }, { name: 'asc' as const }, { id: 'asc' as const }];

const CATEGORY_SELECT = {
  id: true,
  slug: true,
  name: true,
  description: true,
  icon: true,
  order: true,
  active: true,
  seoTitle: true,
  seoDescription: true,
} satisfies Prisma.CategorySelect;

const SUBCATEGORY_SELECT = {
  id: true,
  categoryId: true,
  slug: true,
  name: true,
  description: true,
  order: true,
  active: true,
} satisfies Prisma.SubcategorySelect;

export const categoryRepository = {
  // activeOnly hides inactive categories (with all their children) and inactive children.
  findTree: (activeOnly: boolean) => {
    const where = activeOnly ? { active: true } : {};
    return prisma.category.findMany({
      where,
      select: { ...CATEGORY_SELECT, subcategories: { where, select: SUBCATEGORY_SELECT, orderBy: CATALOGUE_ORDER } },
      orderBy: CATALOGUE_ORDER,
    });
  },

  findCategory: (tx: TxClient, id: string) => tx.category.findUnique({ where: { id }, select: CATEGORY_SELECT }),

  findSubcategory: (tx: TxClient, categoryId: string, id: string) =>
    tx.subcategory.findFirst({ where: { id, categoryId }, select: SUBCATEGORY_SELECT }),

  findCategorySlugsStartingWith: async (tx: TxClient, base: string) => {
    const rows = await tx.category.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
    return rows.map((row) => row.slug);
  },

  findSubcategorySlugsStartingWith: async (tx: TxClient, categoryId: string, base: string) => {
    const rows = await tx.subcategory.findMany({
      where: { categoryId, slug: { startsWith: base } },
      select: { slug: true },
    });
    return rows.map((row) => row.slug);
  },

  createCategory: (tx: TxClient, data: Prisma.CategoryCreateInput) =>
    tx.category.create({ data, select: CATEGORY_SELECT }),

  updateCategory: (tx: TxClient, id: string, data: Prisma.CategoryUpdateInput) =>
    tx.category.update({ where: { id }, data, select: CATEGORY_SELECT }),

  createSubcategory: (tx: TxClient, data: Prisma.SubcategoryUncheckedCreateInput) =>
    tx.subcategory.create({ data, select: SUBCATEGORY_SELECT }),

  updateSubcategory: (tx: TxClient, id: string, data: Prisma.SubcategoryUpdateInput) =>
    tx.subcategory.update({ where: { id }, data, select: SUBCATEGORY_SELECT }),

  // Active categories among the ids, each with only its active children among the subcategory ids.
  findActiveSelection: (tx: TxClient, categoryIds: string[], subcategoryIds: string[]) =>
    tx.category.findMany({
      where: { id: { in: categoryIds }, active: true },
      select: {
        id: true,
        name: true,
        subcategories: { where: { id: { in: subcategoryIds }, active: true }, select: { id: true, name: true } },
      },
    }),
};
