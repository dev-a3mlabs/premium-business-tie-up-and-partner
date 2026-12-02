import { z } from 'zod';
import { CATEGORY_ICONS } from '../../../config/form-options.js';

const catalogueIdSchema = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,47}$/, 'Invalid id');

export const categoryParamsSchema = z.object({ categoryId: catalogueIdSchema });

export const subcategoryParamsSchema = categoryParamsSchema.extend({ subcategoryId: catalogueIdSchema });

const nameSchema = z.string().trim().min(3).max(120);
const orderSchema = z.int32('Enter a non-negative whole number.').min(0, 'Enter a non-negative whole number.');
const subcategoryDescriptionSchema = z.string().trim().max(300);

const notEmpty = (input: object) => Object.keys(input).length > 0;
const NOT_EMPTY_MESSAGE = 'Send at least one field to update';

const categoryFields = {
  name: nameSchema,
  description: z.string().trim().min(10).max(400),
  icon: z.enum(CATEGORY_ICONS),
  order: orderSchema,
  active: z.boolean(),
};

const subcategoryFields = {
  name: nameSchema,
  description: subcategoryDescriptionSchema,
  order: orderSchema,
  active: z.boolean(),
};

export const createCategorySchema = z.strictObject(categoryFields);

export const updateCategorySchema = z
  .strictObject({
    ...categoryFields,
    seoTitle: z.string().trim().min(1).max(200),
    seoDescription: z.string().trim().min(1).max(1000),
  })
  .partial()
  .refine(notEmpty, NOT_EMPTY_MESSAGE);

export const createSubcategorySchema = z.strictObject({
  ...subcategoryFields,
  description: subcategoryDescriptionSchema.default(''),
});

export const updateSubcategorySchema = z.strictObject(subcategoryFields).partial().refine(notEmpty, NOT_EMPTY_MESSAGE);

export type CreateCategoryInput = z.output<typeof createCategorySchema>;
export type UpdateCategoryInput = z.output<typeof updateCategorySchema>;
export type CreateSubcategoryInput = z.output<typeof createSubcategorySchema>;
export type UpdateSubcategoryInput = z.output<typeof updateSubcategorySchema>;
