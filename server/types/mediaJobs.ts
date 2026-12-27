export type MediaJobType = 'image_generation' | 'image_to_cad' | 'mesh_generation';
export type MediaJobStatus = 'queued' | 'processing' | 'uploading' | 'complete' | 'failed';

export interface MediaJob {
  id: string;
  type: MediaJobType;
  user_id: string;
  project_id: string | null;
  prompt: string;
  options: ImageGenerationOptions;
  input_images: string[];
  status: MediaJobStatus;
  progress: number;
  status_message: string | null;
  result_urls: string[] | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  failed_at: string | null;
}

export interface ImageGenerationOptions {
  /** Quality tier: 'fast' | 'quality' | 'ultra' */
  quality: 'fast' | 'quality' | 'ultra';
  /** Aspect ratio */
  aspectRatio: '1:1' | '16:9' | '9:16' | '4:3' | '3:4';
  /** Number of images to generate */
  count: number;
  /** Seed for reproducibility */
  seed?: number;
  /** Model to use (FAL model ID) */
  model?: string;
  /** Guidance scale */
  guidanceScale?: number;
  /** Number of inference steps */
  numInferenceSteps?: number;
  /** Enable safety checker */
  safetyChecker?: boolean;
}

export interface MediaJobProgress {
  stage: 'queued' | 'processing' | 'uploading' | 'complete' | 'failed';
  progress: number;
  message?: string;
  resultUrls?: string[];
  error?: string;
}

export interface CreateMediaJobInput {
  type: MediaJobType;
  userId: string;
  projectId?: string;
  prompt: string;
  options: ImageGenerationOptions;
  inputImages?: string[];
}

// FAL.ai specific types
export interface FalImageGenerationRequest {
  prompt: string;
  image_size?: 'square_hd' | 'square' | 'portrait_4_3' | 'portrait_16_9' | 'landscape_4_3' | 'landscape_16_9';
  num_inference_steps?: number;
  guidance_scale?: number;
  num_images?: number;
  seed?: number;
  enable_safety_checker?: boolean;
  format?: 'jpeg' | 'png';
}

export interface FalImageGenerationResponse {
  images: Array<{
    url: string;
    width: number;
    height: number;
    content_type: string;
  }>;
  timings: Record<string, number>;
  seed: number;
  has_nsfw_concepts: boolean[];
  prompt: string;
}

export interface FalQueueResponse {
  status_url?: string;
  request_id: string;
  status: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';
  response_url?: string;
}