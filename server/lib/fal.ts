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
  prompt: string
): Promise<{ requestId: string; model: string }> {
  if (!isFalEnabled()) {
    throw new Error('FAL.ai not configured. Set FAL_API_KEY in environment.');
  }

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
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`FAL queue submission failed: ${response.status} ${error}`);
  }

  const data = await response.json() as FalQueueResponse;
  return { requestId: data.request_id, model };
}

/** Poll FAL queue for completion */
export async function pollFalQueue(requestId: string, model: string): Promise<FalImageGenerationResponse> {
  if (!isFalEnabled()) {
    throw new Error('FAL.ai not configured');
  }

  const response = await fetch(`${FAL_QUEUE_URL}/${model}/requests/${requestId}`, {
    headers: getHeaders(),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`FAL queue poll failed: ${response.status} ${error}`);
  }

  return response.json() as Promise<FalImageGenerationResponse>;
}

/** Synchronous image generation (for fast models) */
export async function generateFalImageSync(
  options: ImageGenerationOptions,
  prompt: string
): Promise<FalImageGenerationResponse> {
  if (!isFalEnabled()) {
    throw new Error('FAL.ai not configured. Set FAL_API_KEY in environment.');
  }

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
  onProgress?: (progress: number, message: string) => void
): Promise<string[]> {
  const isFast = options.quality === 'fast';
  
  if (isFast) {
    // Fast mode: synchronous
    onProgress?.(10, 'Starting fast generation...');
    const result = await generateFalImageSync(options, prompt);
    onProgress?.(100, 'Complete');
    return result.images.map(img => img.url);
  } else {
    // Quality/Ultra: async queue with polling
    onProgress?.(5, 'Submitting to queue...');
    const { requestId, model } = await submitFalImageGeneration(options, prompt);
    onProgress?.(15, 'Queued, waiting for GPU...');

    let progress = 15;
    const maxPolls = 120; // 2 minutes max
    let polls = 0;

    while (polls < maxPolls) {
      await new Promise(r => setTimeout(r, 2000)); // Poll every 2s
      polls++;

      try {
        const result = await pollFalQueue(requestId, model);
        
        if (result.images && result.images.length > 0) {
          onProgress?.(100, 'Complete');
          return result.images.map(img => img.url);
        }
      } catch (e) {
        // Might be still processing
      }

      progress = Math.min(15 + (polls / maxPolls) * 80, 90);
      onProgress?.(progress, `Processing... (${Math.round((polls / maxPolls) * 100)}%)`);
    }

    throw new Error('Generation timed out');
  }
}