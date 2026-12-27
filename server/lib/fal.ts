import { env } from '../env.js';
import type { FalImageGenerationRequest, FalImageGenerationResponse, FalQueueResponse, ImageGenerationOptions } from '../types/mediaJobs.js';

const FAL_BASE_URL = 'https://fal.run';
const FAL_QUEUE_URL = 'https://queue.fal.run';

interface FalConfig {
  apiKey: string;
  enabled: boolean;
}

let falConfig: FalConfig = {
  apiKey: env.fal.apiKey,
  enabled: env.fal.enabled,
};

export function updateFalConfig(config: Partial<FalConfig>): void {
  falConfig = { ...falConfig, ...config };
}

export function isFalEnabled(): boolean {
  return falConfig.enabled && Boolean(falConfig.apiKey);
}

function getHeaders(): HeadersInit {
  return {
    'Authorization': `Key ${falConfig.apiKey}`,
    'Content-Type': 'application/json',
  };
}

function abortError(): Error {
  const error = new Error('Aborted');
  error.name = 'AbortError';
  return error;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw abortError();
}

/** Wait for ms, but stop at once if the signal aborts */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolveWait, rejectWait) => {
    if (signal?.aborted) {
      rejectWait(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      rejectWait(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolveWait();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function mapQualityToModel(quality: 'fast' | 'quality' | 'ultra'): string {
  switch (quality) {
    case 'fast':
      return 'fal-ai/flux/schnell'; // Fast, 4 steps
    case 'quality':
      return 'fal-ai/flux-pro/v1.1'; // Balanced
    case 'ultra':
      return 'fal-ai/flux-pro/v1.1-ultra'; // High quality
    default:
      return 'fal-ai/flux-pro/v1.1';
  }
}

function mapAspectRatio(ratio: ImageGenerationOptions['aspectRatio']): FalImageGenerationRequest['image_size'] {
  const map: Record<string, FalImageGenerationRequest['image_size']> = {
    '1:1': 'square_hd',
    '16:9': 'landscape_16_9',
    '9:16': 'portrait_16_9',
    '4:3': 'landscape_4_3',
    '3:4': 'portrait_4_3',
  };
  return map[ratio] || 'square_hd';
}

function mapQualityToSteps(quality: 'fast' | 'quality' | 'ultra'): number {
  switch (quality) {
    case 'fast': return 4;
    case 'quality': return 28;
    case 'ultra': return 50;
    default: return 28;
  }
}

function mapQualityToGuidance(quality: 'fast' | 'quality' | 'ultra'): number {
  switch (quality) {
    case 'fast': return 0; // Flux schnell doesn't use guidance
    case 'quality': return 3.5;
    case 'ultra': return 4.5;
    default: return 3.5;
  }
}

/** Submit image generation to FAL queue (async) */
export async function submitFalImageGeneration(
  options: ImageGenerationOptions,
  prompt: string,
  signal?: AbortSignal
): Promise<{ statusUrl: string; responseUrl: string }> {
  if (!isFalEnabled()) {
    throw new Error('FAL.ai not configured. Set FAL_API_KEY in environment.');
  }
  checkAborted(signal);

  const model = options.model || mapQualityToModel(options.quality);
  const imageSize = mapAspectRatio(options.aspectRatio);
  const numInferenceSteps = options.numInferenceSteps ?? mapQualityToSteps(options.quality);
  const guidanceScale = options.guidanceScale ?? mapQualityToGuidance(options.quality);

  const request: FalImageGenerationRequest = {
    prompt,
    image_size: imageSize,
    num_inference_steps: numInferenceSteps,
    guidance_scale: guidanceScale,
    num_images: Math.min(options.count, 4), // FAL typically max 4
    seed: options.seed,
    enable_safety_checker: options.safetyChecker ?? true,
    format: 'png',
  };

  const response = await fetch(`${FAL_QUEUE_URL}/${model}`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`FAL queue submission failed: ${response.status} ${error}`);
  }

  const data = await response.json() as FalQueueResponse;
  if (!data.status_url || !data.response_url) {
    throw new Error('FAL queue submission returned no status or result URL');
  }
  return { statusUrl: data.status_url, responseUrl: data.response_url };
}

/**
 * Check a queued request once. Returns null while it is still running.
 * Uses the URLs FAL returned, because they omit the model subpath.
 */
export async function pollFalQueue(
  statusUrl: string,
  responseUrl: string,
  signal?: AbortSignal
): Promise<FalImageGenerationResponse | null> {
  checkAborted(signal);

  const statusResponse = await fetch(statusUrl, { headers: getHeaders(), signal });
  if (!statusResponse.ok) {
    throw new FalHttpError(statusResponse.status, await statusResponse.text());
  }
  const { status } = await statusResponse.json() as { status: string };
  if (status !== 'COMPLETED') return null;

  // A failed request is also COMPLETED; its result request returns the error.
  const result = await fetch(responseUrl, { headers: getHeaders(), signal });
  if (!result.ok) {
    throw new FalHttpError(result.status, await result.text(), true);
  }
  return result.json() as Promise<FalImageGenerationResponse>;
}

class FalHttpError extends Error {
  readonly retryable: boolean;

  constructor(status: number, body: string, final = false) {
    super(`FAL request failed: ${status} ${body.slice(0, 500)}`);
    this.retryable = !final && (status === 429 || status >= 500);
  }
}

/** Synchronous image generation (for fast models) */
export async function generateFalImageSync(
  options: ImageGenerationOptions,
  prompt: string,
  signal?: AbortSignal
): Promise<FalImageGenerationResponse> {
  if (!isFalEnabled()) {
    throw new Error('FAL.ai not configured. Set FAL_API_KEY in environment.');
  }
  checkAborted(signal);

  const model = options.model || mapQualityToModel(options.quality);
  const imageSize = mapAspectRatio(options.aspectRatio);
  const numInferenceSteps = options.numInferenceSteps ?? mapQualityToSteps(options.quality);
  const guidanceScale = options.guidanceScale ?? mapQualityToGuidance(options.quality);

  const request: FalImageGenerationRequest = {
    prompt,
    image_size: imageSize,
    num_inference_steps: numInferenceSteps,
    guidance_scale: guidanceScale,
    num_images: Math.min(options.count, 4),
    seed: options.seed,
    enable_safety_checker: options.safetyChecker ?? true,
    format: 'png',
  };

  const response = await fetch(`${FAL_BASE_URL}/${model}`, {
    method: 'POST',
    headers: getHeaders(),
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`FAL sync generation failed: ${response.status} ${error}`);
  }

  return response.json() as Promise<FalImageGenerationResponse>;
}

/** Generate image with automatic sync/async selection based on quality */
export async function generateImage(
  options: ImageGenerationOptions,
  prompt: string,
  onProgress?: (progress: number, message: string) => void,
  signal?: AbortSignal
): Promise<string[]> {
  const isFast = options.quality === 'fast';

  if (isFast) {
    // Fast mode: synchronous
    checkAborted(signal);
    onProgress?.(10, 'Starting fast generation...');
    const result = await generateFalImageSync(options, prompt, signal);
    checkAborted(signal);
    onProgress?.(100, 'Complete');
    return result.images.map(img => img.url);
  } else {
    // Quality/Ultra: async queue with polling
    checkAborted(signal);
    onProgress?.(5, 'Submitting to queue...');
    const { statusUrl, responseUrl } = await submitFalImageGeneration(options, prompt, signal);
    checkAborted(signal);
    onProgress?.(15, 'Queued, waiting for GPU...');

    const maxPolls = 120; // 2 minutes max
    let polls = 0;

    while (polls < maxPolls) {
      await wait(2000, signal); // Poll every 2s, stop at once on cancel
      polls++;

      let result: FalImageGenerationResponse | null = null;
      try {
        result = await pollFalQueue(statusUrl, responseUrl, signal);
      } catch (error) {
        // A cancel must stop the job, not count as a failed poll.
        if (signal?.aborted) throw abortError();
        // Retry network drops, rate limits and server errors; report the rest.
        if (error instanceof FalHttpError && !error.retryable) throw error;
      }
      checkAborted(signal);

      if (result) {
        if (!result.images?.length) throw new Error('FAL returned no images');
        onProgress?.(100, 'Complete');
        return result.images.map(img => img.url);
      }

      const progress = Math.min(15 + (polls / maxPolls) * 80, 90);
      onProgress?.(progress, `Processing... (${Math.round((polls / maxPolls) * 100)}%)`);
    }

    throw new Error('Generation timed out');
  }
}