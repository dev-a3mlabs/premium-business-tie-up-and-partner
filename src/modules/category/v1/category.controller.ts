import type { Request, Response } from 'express';
import { sendSuccess } from '../../../utils/response.js';
import { categoryService } from '../category.service.js';

export const listCategories = async (_req: Request, res: Response) => {
  const data = await categoryService.listActive();
  res.set('Cache-Control', 'no-store');
  sendSuccess(res, { message: 'Categories fetched', data });
};
