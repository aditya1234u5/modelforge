import { Router } from 'express';
import { generateFromImage, generateFromPrompt } from '../lib/ai';
import { authenticate } from '../lib/auth';
import { HttpError, route } from '../lib/http';
import { isValidImageDataUrl, optionalString, requireString } from '../lib/validate';

export const aiRouter = Router();

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 12;
const buckets = new Map<string, number[]>();

function rateLimit(key: string): void {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    throw new HttpError('Too many generations. Wait a minute and try again.', 429, 'rate_limited');
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 500) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t > WINDOW_MS)) buckets.delete(k);
    }
  }
}

aiRouter.post(
  '/generate',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`generate:${auth.userId}`);

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 3, max: 2000 });
    const currentCode = optionalString(req.body?.currentCode, 'currentCode', 40_000);
    const result = await generateFromPrompt(prompt, currentCode);

    res.json(result);
  }),
);

aiRouter.post(
  '/analyze-image',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`image:${auth.userId}`);

    if (!isValidImageDataUrl(req.body?.imageDataUrl)) {
      throw new HttpError('Upload a PNG, JPEG, WebP or GIF image under 6 MB.', 400, 'invalid_image');
    }
    const guidance = optionalString(req.body?.prompt, 'prompt', 1200) ?? '';

    const result = await generateFromImage(req.body.imageDataUrl, guidance.trim());
    res.json(result);
  }),
);
