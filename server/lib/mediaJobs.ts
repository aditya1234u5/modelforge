import { createClient } from '@supabase/supabase-js';
import { env } from '../env.js';
import type { MediaJob, MediaJobType, ImageGenerationOptions } from '../types/mediaJobs.js';

// Create service client for job processing
const supabase = env.supabase.configured
  ? createClient(env.supabase.url!, env.supabase.serviceKey!)
  : null;

export interface CreateMediaJobInput {
  type: MediaJobType;
  userId: string;
  projectId?: string;
  prompt: string;
  options: ImageGenerationOptions;
  inputImages?: string[]; // base64 data URLs
}

export interface MediaJobProgress {
  stage: 'queued' | 'processing' | 'uploading' | 'complete' | 'failed';
  progress: number; // 0-100
  message?: string;
  resultUrls?: string[];
  error?: string;
}

const JOB_TABLE = 'media_jobs';
const PROGRESS_CHANNEL = 'media_job_progress';

/** Create a new media job and return its ID */
export async function createMediaJob(input: CreateMediaJobInput): Promise<string> {
  if (!supabase) throw new Error('Supabase not configured - media jobs require database');

  const { data, error } = await supabase
    .from(JOB_TABLE)
    .insert({
      type: input.type,
      user_id: input.userId,
      project_id: input.projectId ?? null,
      prompt: input.prompt,
      options: input.options,
      input_images: input.inputImages ?? [],
      status: 'queued',
      progress: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .select('id')
    .single();

  if (error) throw error;
  return data.id;
}

/** Get job by ID */
export async function getMediaJob(jobId: string): Promise<MediaJob | null> {
  if (!supabase) return null;

  const { data, error } = await supabase
    .from(JOB_TABLE)
    .select('*')
    .eq('id', jobId)
    .single();

  if (error) return null;
  return data;
}

/** Get jobs for a user */
export async function getUserMediaJobs(userId: string, limit = 50): Promise<MediaJob[]> {
  if (!supabase) return [];

  const { data, error } = await supabase
    .from(JOB_TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return [];
  return data ?? [];
}

/** Update job status and progress */
export async function updateMediaJobProgress(jobId: string, progress: MediaJobProgress): Promise<void> {
  if (!supabase) return;

  const updates: Record<string, unknown> = {
    status: progress.stage,
    progress: progress.progress,
    updated_at: new Date().toISOString(),
  };

  if (progress.message) updates.status_message = progress.message;
  if (progress.resultUrls) updates.result_urls = progress.resultUrls;
  if (progress.error) updates.error = progress.error;
  if (progress.stage === 'complete') updates.completed_at = new Date().toISOString();
  if (progress.stage === 'failed') updates.failed_at = new Date().toISOString();

  const { error } = await supabase.from(JOB_TABLE).update(updates).eq('id', jobId);
  if (error) console.error('Failed to update media job:', error);

  // Broadcast progress via realtime
  await broadcastProgress(jobId, progress);
}

/** Broadcast progress to subscribed clients */
async function broadcastProgress(jobId: string, progress: MediaJobProgress): Promise<void> {
  if (!supabase) return;

  try {
    await supabase.channel(PROGRESS_CHANNEL).send({
      type: 'broadcast',
      event: 'progress',
      payload: { jobId, ...progress },
    });
  } catch {
    // Ignore broadcast errors
  }
}

/** Subscribe to job progress (for SSE/WebSocket) */
export function subscribeToJobProgress(jobId: string, callback: (progress: MediaJobProgress) => void): () => void {
  if (!supabase) return () => {};

  const channel = supabase.channel(`${PROGRESS_CHANNEL}:${jobId}`);
  
  channel.on('broadcast', { event: 'progress' }, ({ payload }) => {
    if (payload.jobId === jobId) {
      callback(payload as MediaJobProgress);
    }
  });

  channel.subscribe();

  return () => {
    channel.unsubscribe();
  };
}

/** Mark job as complete with results */
export async function completeMediaJob(jobId: string, resultUrls: string[]): Promise<void> {
  await updateMediaJobProgress(jobId, {
    stage: 'complete',
    progress: 100,
    message: 'Generation complete',
    resultUrls,
  });
}

/** Mark job as failed */
export async function failMediaJob(jobId: string, error: string): Promise<void> {
  await updateMediaJobProgress(jobId, {
    stage: 'failed',
    progress: 0,
    message: 'Generation failed',
    error,
  });
}