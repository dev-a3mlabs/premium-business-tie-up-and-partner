import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { prisma } from '../src/db/prisma.js';
import type { Prisma } from '../src/generated/prisma/client.js';
import { hashPassword } from '../src/utils/password.js';
import { logger } from '../src/utils/logger.js';

const seedEnvSchema = z.object({
  PLATFORM_ADMIN_NAME: z.string().trim().min(2).max(120),
  PLATFORM_ADMIN_EMAIL: z.string().trim().toLowerCase().pipe(z.email('PLATFORM_ADMIN_EMAIL must be a valid email')),
  PLATFORM_ADMIN_PASSWORD: z.string().min(8, 'PLATFORM_ADMIN_PASSWORD must be at least 8 characters'),
});

const seedPlatformAdmin = async () => {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    logger.error('Invalid seed environment variables:', z.flattenError(parsed.error).fieldErrors);
    process.exitCode = 1;
    return;
  }
  const { PLATFORM_ADMIN_NAME, PLATFORM_ADMIN_EMAIL, PLATFORM_ADMIN_PASSWORD } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email: PLATFORM_ADMIN_EMAIL }, select: { id: true } });
  if (existing) {
    logger.info(`Platform admin already exists (${PLATFORM_ADMIN_EMAIL}), skipping create`);
    return;
  }

  await prisma.user.create({
    data: {
      name: PLATFORM_ADMIN_NAME,
      email: PLATFORM_ADMIN_EMAIL,
      passwordHash: await hashPassword(PLATFORM_ADMIN_PASSWORD),
      isPlatformAdmin: true,
    },
  });
  logger.info(`Platform admin created (${PLATFORM_ADMIN_EMAIL})`);
};

// Inserts only ids that are missing, so a rerun never duplicates rows or resets admin edits.
// A slug clash with an existing row fails the seed instead of being skipped.
const seedCategories = async () => {
  const file = await readFile(new URL('./data/categories.json', import.meta.url), 'utf8');
  const { categories, subcategories } = JSON.parse(file) as {
    categories: Prisma.CategoryCreateManyInput[];
    subcategories: Prisma.SubcategoryCreateManyInput[];
  };

  const [existingCategories, existingSubcategories] = await Promise.all([
    prisma.category.findMany({ select: { id: true } }),
    prisma.subcategory.findMany({ select: { id: true } }),
  ]);
  const categoryIds = new Set(existingCategories.map((row) => row.id));
  const subcategoryIds = new Set(existingSubcategories.map((row) => row.id));

  const [addedCategories, addedSubcategories] = await prisma.$transaction([
    prisma.category.createMany({ data: categories.filter((row) => !categoryIds.has(row.id!)) }),
    prisma.subcategory.createMany({ data: subcategories.filter((row) => !subcategoryIds.has(row.id!)) }),
  ]);
  logger.info(`Categories seeded: ${addedCategories.count} categories, ${addedSubcategories.count} subcategories added`);

  // Rows seeded before the written SEO texts still have seoDescription = description; only those are updated,
  // so a rerun and categories already edited by an admin are left alone.
  const updates = await prisma.$transaction(
    categories.map((row) =>
      prisma.category.updateMany({
        where: { id: row.id, seoDescription: row.description, NOT: { seoDescription: row.seoDescription } },
        data: { seoDescription: row.seoDescription },
      }),
    ),
  );
  const updated = updates.reduce((sum, result) => sum + result.count, 0);
  logger.info(`Category SEO descriptions updated: ${updated}`);
};

const seed = async () => {
  await seedPlatformAdmin();
  await seedCategories();
};

seed()
  .catch((err) => {
    logger.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
