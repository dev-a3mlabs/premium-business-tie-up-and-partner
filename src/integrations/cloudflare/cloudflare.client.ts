import axios, { isAxiosError } from 'axios';
import { env } from '../../config/env.js';
import { ERROR_CODES } from '../../config/error-codes.js';
import { ApiError } from '../../utils/ApiError.js';
import { logger } from '../../utils/logger.js';

type SiteverifyResponse = { success: boolean; 'error-codes': string[] };

const http = axios.create({
  baseURL: 'https://challenges.cloudflare.com/turnstile/v0',
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

export const cloudflareClient = {
  // Fails closed: if Cloudflare can't be reached, the request is refused.
  verifyTurnstile: async (token: string) => {
    let result: SiteverifyResponse;
    try {
      ({ data: result } = await http.post<SiteverifyResponse>('/siteverify', {
        secret: env.CLOUDFLARE_SECRET_API_KEY,
        response: token,
      }));
    } catch (err) {
      // A rejected token can come back as a 400 with a normal siteverify body.
      const body = isAxiosError(err) ? err.response?.data : undefined;
      if (typeof body?.success !== 'boolean') {
        // Only the status is logged so the secret in err.config never reaches the logs.
        const status = isAxiosError(err) ? (err.response?.status ?? err.code) : (err as Error).message;
        logger.error('Turnstile verification failed', { status });
        throw ApiError.serviceUnavailable(
          'This is unavailable right now. Please try again shortly.',
          ERROR_CODES.CAPTCHA_UNAVAILABLE,
        );
      }
      result = body;
    }

    if (!result.success) {
      logger.warn('Turnstile rejected token', { errorCodes: result['error-codes'] });
      throw ApiError.forbidden('Verification failed. Please try again.', ERROR_CODES.CAPTCHA_FAILED);
    }
  },
};
