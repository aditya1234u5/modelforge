import { Router } from 'express';
import { authenticate } from '../lib/auth';
import { HttpError, route } from '../lib/http';
import { requireString, optionalString, optionalNumber } from '../lib/validate';
import { createMediaJob, getMediaJob, getUserMediaJobs, subscribeToJobProgress, updateMediaJobProgress } from '../lib/mediaJobs.js';
import { processJob, abortJob } from '../lib/jobProcessor.js';
import { isFalEnabled } from '../lib/fal.js';
import type { ImageGenerationOptions, CreateMediaJobInput, MediaJobProgress } from '../types/mediaJobs.js';

export const mediaRouter = Router();

const WINDOW_MS = 60_000;
const MAX_REQUESTS = 6; // Lower limit for image generation

const buckets = new Map<string, number[]>();

function rateLimit(key: string): void {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= MAX_REQUESTS) {
    throw new HttpError('Too many image generations. Wait a minute and try again.', 429, 'rate_limited');
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 500) {
    for (const [k, v] of buckets) {
      if (v.every((t) => now - t > WINDOW_MS)) buckets.delete(k);
    }
  }
}

// ============================================================
// Image Generation (FAL.ai)
// ============================================================

mediaRouter.post(
  '/generate-image',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`generate-image:${auth.userId}`);

    if (!isFalEnabled()) {
      throw new HttpError('Image generation unavailable. Configure FAL_API_KEY.', 503, 'fal_not_configured');
    }

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 3, max: 2000 });

    // Parse options with defaults matching CADAM quality tiers
    const quality = (optionalString(req.body?.quality, 'quality', 10) as 'fast' | 'quality' | 'ultra') || 'quality';
    const aspectRatio = (optionalString(req.body?.aspectRatio, 'aspectRatio', 10) as ImageGenerationOptions['aspectRatio']) || '1:1';
    const count = Math.min(Math.max(optionalNumber(req.body?.count, 'count', 1) ?? 1, 1), 4);
    const seed = optionalNumber(req.body?.seed, 'seed');
    const model = optionalString(req.body?.model, 'model', 50);
    const guidanceScale = optionalNumber(req.body?.guidanceScale, 'guidanceScale');
    const numInferenceSteps = optionalNumber(req.body?.numInferenceSteps, 'numInferenceSteps');
    const safetyChecker = req.body?.safetyChecker !== false;

    const options: ImageGenerationOptions = {
      quality,
      aspectRatio,
      count,
      seed,
      model,
      guidanceScale,
      numInferenceSteps,
      safetyChecker,
    };

    // Create media job
    const jobInput: CreateMediaJobInput = {
      type: 'image_generation',
      userId: auth.userId,
      projectId: req.body?.projectId,
      prompt,
      options,
    };

    const jobId = await createMediaJob(jobInput);

    // Start processing asynchronously (fire and forget)
    processJob(jobId).catch((err: unknown) => {
      console.error(`[Media] Job ${jobId} processing error:`, err);
    });

    // Return job ID immediately for polling/SSE
    res.status(202).json({ jobId, status: 'queued' });
  }),
);

// Synchronous image generation (for fast mode only)
mediaRouter.post(
  '/generate-image-sync',
  route(async (req, res) => {
    const auth = await authenticate(req);
    rateLimit(`generate-image-sync:${auth.userId}`);

    if (!isFalEnabled()) {
      throw new HttpError('Image generation unavailable. Configure FAL_API_KEY.', 503, 'fal_not_configured');
    }

    const prompt = requireString(req.body?.prompt, 'prompt', { min: 3, max: 2000 });
    const quality = (optionalString(req.body?.quality, 'quality', 10) as 'fast' | 'quality' | 'ultra') || 'fast'; // Force fast for sync

    if (quality !== 'fast') {
      throw new HttpError('Synchronous generation only supports quality="fast". Use /generate-image for async.', 400, 'invalid_quality');
    }

    const aspectRatio = (optionalString(req.body?.aspectRatio, 'aspectRatio', 10) as ImageGenerationOptions['aspectRatio']) || '1:1';
    const count = Math.min(Math.max(optionalNumber(req.body?.count, 'count', 1) ?? 1, 1), 4);
    const seed = optionalNumber(req.body?.seed, 'seed');

    const options: ImageGenerationOptions = {
      quality: 'fast',
      aspectRatio,
      count,
      seed,
      guidanceScale: 0,
      numInferenceSteps: 4,
      safetyChecker: true,
    };

    // Import here to avoid circular deps
    const { generateImage } = await import('../lib/fal.js');

    try {
      const urls = await generateImage(options, prompt);
      res.json({ urls, prompt });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Generation failed';
      throw new HttpError(message, 500, 'generation_failed');
    }
  }),
);

// ============================================================
// Job Status & Progress
// ============================================================

mediaRouter.get(
  '/jobs/:jobId',
  route(async (req, res) => {
    await authenticate(req);
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    const job = await getMediaJob(jobId);
    
    if (!job) {
      throw new HttpError('Job not found', 404, 'not_found');
    }

    // Verify ownership
    const auth = await authenticate(req);
    if (job.user_id !== auth.userId) {
      throw new HttpError('Forbidden', 403, 'forbidden');
    }

    res.json(job);
  }),
);

// SSE endpoint for real-time progress
mediaRouter.get(
  '/jobs/:jobId/progress',
  route(async (req, res) => {
    await authenticate(req);
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    
    const job = await getMediaJob(jobId);
    if (!job) {
      throw new HttpError('Job not found', 404, 'not_found');
    }

    const auth = await authenticate(req);
    if (job.user_id !== auth.userId) {
      throw new HttpError('Forbidden', 403, 'forbidden');
    }

    // Set up SSE
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendEvent = (data: object) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const sendStatus = () => {
      sendEvent({
        type: 'status',
        jobId,
        status: job.status,
        progress: job.progress,
        message: job.status_message,
        resultUrls: job.result_urls,
        error: job.error,
      });
    };

    // A finished job sends no more events, so report its state and stop.
    if (job.status === 'complete' || job.status === 'failed') {
      sendStatus();
      res.end();
      return;
    }

    let stopped = false;
    let ready = false;
    let unsubscribe = () => {};
    let heartbeat: NodeJS.Timeout | null = null;
    const pending: MediaJobProgress[] = [];

    const stop = () => {
      if (stopped) return;
      stopped = true;
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
      unsubscribe();
    };

    const pushProgress = (progress: MediaJobProgress) => {
      sendEvent({ type: 'progress', ...progress });
      if (progress.stage === 'complete' || progress.stage === 'failed') {
        stop();
        res.end();
      }
    };

    // Subscribe before sending the current state, so no update is missed.
    // Events that arrive before the state is sent are held in `pending`.
    unsubscribe = subscribeToJobProgress(jobId, (progress) => {
      if (stopped) return;
      if (!ready) {
        pending.push(progress);
        return;
      }
      pushProgress(progress);
    });

    // Heartbeat
    heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 30_000);

    req.on('close', stop);

    sendStatus();
    ready = true;
    for (const progress of pending.splice(0)) {
      pushProgress(progress);
      if (res.writableEnded) break;
    }
  }),
);

// List user's media jobs
mediaRouter.get(
  '/jobs',
  route(async (req, res) => {
    const auth = await authenticate(req);
    const limit = Math.min(optionalNumber(req.query.limit, 'limit', 100) ?? 50, 100);
    const jobs = await getUserMediaJobs(auth.userId, limit);
    res.json({ jobs });
  }),
);

// Cancel a job
mediaRouter.post(
  '/jobs/:jobId/cancel',
  route(async (req, res) => {
    await authenticate(req);
    const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
    
    const job = await getMediaJob(jobId);
    if (!job) {
      throw new HttpError('Job not found', 404, 'not_found');
    }

    const auth = await authenticate(req);
    if (job.user_id !== auth.userId) {
      throw new HttpError('Forbidden', 403, 'forbidden');
    }

    if (job.status === 'complete' || job.status === 'failed') {
      throw new HttpError('Cannot cancel completed job', 400, 'invalid_state');
    }

    // Stop the running job first, then mark it failed. The processor checks
    // the abort signal, and its late writes are skipped for a failed job.
    const aborted = abortJob(jobId);
    const marked = await updateMediaJobProgress(jobId, {
      stage: 'failed',
      progress: 0,
      message: 'Cancelled',
      error: 'Cancelled by user',
    });

    // The processor may mark the job failed first, so `aborted` also counts.
    res.json({ success: aborted || marked });
  }),
);

// ============================================================
// FAL Health Check
// ============================================================

mediaRouter.get(
  '/fal/health',
  route(async (_req, res) => {
    if (!isFalEnabled()) {
      res.json({ available: false, error: 'FAL_API_KEY not configured' });
      return;
    }

    try {
      // Quick test with minimal request
      const response = await fetch('https://fal.run/fal-ai/flux/schnell', {
        method: 'POST',
        headers: {
          'Authorization': `Key ${process.env.FAL_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prompt: 'test', num_inference_steps: 1, num_images: 1 }),
        signal: AbortSignal.timeout(10_000),
      });

      if (response.ok) {
        res.json({ available: true });
      } else {
        res.json({ available: false, error: `HTTP ${response.status}` });
      }
    } catch {
      res.json({ available: false, error: 'Connection failed' });
    }
  }),
);

// ============================================================
// Available Models / Quality Tiers Info
// ============================================================

mediaRouter.get(
  '/models',
  route(async (_req, res) => {
    res.json({
      qualityTiers: [
        {
          id: 'fast',
          name: 'Fast',
          description: '~2-4 seconds, Flux Schnell (4 steps)',
          model: 'fal-ai/flux/schnell',
          steps: 4,
          guidance: 0,
          async: false,
          cost: 'low',
        },
        {
          id: 'quality',
          name: 'Quality',
          description: '~15-30 seconds, Flux Pro v1.1 (28 steps)',
          model: 'fal-ai/flux-pro/v1.1',
          steps: 28,
          guidance: 3.5,
          async: true,
          cost: 'medium',
        },
        {
          id: 'ultra',
          name: 'Ultra',
          description: '~30-60 seconds, Flux Pro v1.1 Ultra (50 steps)',
          model: 'fal-ai/flux-pro/v1.1-ultra',
          steps: 50,
          guidance: 4.5,
          async: true,
          cost: 'high',
        },
      ],
      aspectRatios: [
        { id: '1:1', name: 'Square', size: '1024x1024' },
        { id: '16:9', name: 'Landscape', size: '1344x768' },
        { id: '9:16', name: 'Portrait', size: '768x1344' },
        { id: '4:3', name: 'Landscape 4:3', size: '1152x864' },
        { id: '3:4', name: 'Portrait 4:3', size: '864x1152' },
      ],
      maxImages: 4,
    });
  }),
);