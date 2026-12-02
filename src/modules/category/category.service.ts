import { ACTIVITY_TYPES } from '../../config/activity-types.js';
import { withTransaction, type TxClient } from '../../db/transaction.js';
import { ActivityVisibility, type User } from '../../generated/prisma/client.js';
import { ApiError, type ErrorDetail } from '../../utils/ApiError.js';
import { nextFreeSlug, slugify } from '../../utils/slug.js';
import { activityRepository } from '../activity/activity.repository.js';
import type { RequirementInput } from '../request/v1/request.schema.js';
import { categoryRepository } from './category.repository.js';
import type {
  CreateCategoryInput,
  CreateSubcategoryInput,
  UpdateCategoryInput,
  UpdateSubcategoryInput,
} from './v1/category.schema.js';

const SLUG_FALLBACK = 'item';

const seoTitle = (name: string) => `${name} — Find Specialists | Nexora`;

const categoryNotFound = () => ApiError.notFound('Category not found');

const findCategoryOrThrow = async (tx: TxClient, categoryId: string) => {
  const category = await categoryRepository.findCategory(tx, categoryId);
  if (!category) throw categoryNotFound();
  return category;
};

const recordChange = (
  tx: TxClient,
  admin: User,
  type: string,
  message: string,
  metadata: { categoryId: string; subcategoryId?: string; fields: string[] },
) =>
  activityRepository.create(tx, {
    actorId: admin.id,
    entityId: metadata.subcategoryId ?? metadata.categoryId,
    type,
    message,
    visibility: ActivityVisibility.internal,
    metadata,
  });

export const categoryService = {
  listActive: async () => ({ categories: await categoryRepository.findTree(true) }),

  listAll: async () => ({ categories: await categoryRepository.findTree(false) }),

  // A slug race between two creates hits the unique key and returns 409 CONFLICT.
  createCategory: (admin: User, input: CreateCategoryInput) =>
    withTransaction(async (tx) => {
      const base = slugify(input.name, SLUG_FALLBACK);
      const slug = nextFreeSlug(base, await categoryRepository.findCategorySlugsStartingWith(tx, base));
      const category = await categoryRepository.createCategory(tx, {
        ...input,
        slug,
        seoTitle: seoTitle(input.name),
        seoDescription: input.description,
      });
      await recordChange(tx, admin, ACTIVITY_TYPES.categoryCreated, `Category "${category.name}" created.`, {
        categoryId: category.id,
        fields: Object.keys(input),
      });
      return category;
    }),

  // The slug never changes, so the public URL stays the same after a rename.
  // A rename regenerates seoTitle unless one is sent; a description edit never touches seoDescription.
  updateCategory: (admin: User, categoryId: string, input: UpdateCategoryInput) =>
    withTransaction(async (tx) => {
      await findCategoryOrThrow(tx, categoryId);
      const category = await categoryRepository.updateCategory(tx, categoryId, {
        ...input,
        ...(input.name !== undefined && input.seoTitle === undefined && { seoTitle: seoTitle(input.name) }),
      });
      await recordChange(tx, admin, ACTIVITY_TYPES.categoryUpdated, `Category "${category.name}" updated.`, {
        categoryId,
        fields: Object.keys(input),
      });
      return category;
    }),

  createSubcategory: (admin: User, categoryId: string, input: CreateSubcategoryInput) =>
    withTransaction(async (tx) => {
      await findCategoryOrThrow(tx, categoryId);
      const base = slugify(input.name, SLUG_FALLBACK);
      const slug = nextFreeSlug(base, await categoryRepository.findSubcategorySlugsStartingWith(tx, categoryId, base));
      const subcategory = await categoryRepository.createSubcategory(tx, { ...input, categoryId, slug });
      await recordChange(
        tx,
        admin,
        ACTIVITY_TYPES.subcategoryCreated,
        `Subcategory "${subcategory.name}" created.`,
        { categoryId, subcategoryId: subcategory.id, fields: Object.keys(input) },
      );
      return subcategory;
    }),

  updateSubcategory: (admin: User, categoryId: string, subcategoryId: string, input: UpdateSubcategoryInput) =>
    withTransaction(async (tx) => {
      if (!(await categoryRepository.findSubcategory(tx, categoryId, subcategoryId))) {
        throw ApiError.notFound('Subcategory not found');
      }
      const subcategory = await categoryRepository.updateSubcategory(tx, subcategoryId, input);
      await recordChange(
        tx,
        admin,
        ACTIVITY_TYPES.subcategoryUpdated,
        `Subcategory "${subcategory.name}" updated.`,
        { categoryId, subcategoryId, fields: Object.keys(input) },
      );
      return subcategory;
    }),

  // Checks every catalogue selection is active and takes the labels from the catalogue, not the client.
  // Other / Not specified selections arrive with null ids and pass through unchanged.
  resolveRequirements: async (tx: TxClient, requirements: RequirementInput[]) => {
    const categoryIds = [...new Set(requirements.flatMap((r) => r.categoryId ?? []))];
    const subcategoryIds = [...new Set(requirements.flatMap((r) => r.subcategoryId ?? []))];
    const rows = await categoryRepository.findActiveSelection(tx, categoryIds, subcategoryIds);
    const categories = new Map(rows.map((row) => [row.id, row]));

    const details: ErrorDetail[] = [];
    const resolved = requirements.map((requirement, index) => {
      if (!requirement.categoryId) return requirement;

      const category = categories.get(requirement.categoryId);
      if (!category) {
        details.push({ field: `requirements.${index}.categoryId`, message: 'Choose an available category.' });
        return requirement;
      }
      if (!requirement.subcategoryId) return { ...requirement, categoryLabel: category.name };

      const subcategory = category.subcategories.find((sub) => sub.id === requirement.subcategoryId);
      if (!subcategory) {
        details.push({
          field: `requirements.${index}.subcategoryId`,
          message: 'Choose an available subcategory for this category.',
        });
        return requirement;
      }
      return { ...requirement, categoryLabel: category.name, subcategoryLabel: subcategory.name };
    });

    if (details.length) throw ApiError.validation(details);
    return resolved;
  },
};
