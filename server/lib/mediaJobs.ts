import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

/* ------------------------------------------------------------------ local */

const dbPath = resolve(process.cwd(), 'data/local-media-jobs.json');
let queue: Promise<unknown> = Promise.resolve();

function withLock<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function readDb(): Promise<MediaJob[]> {
  try {
    const raw = await readFile(dbPath, 'utf8');
    const parsed = JSON.parse(raw) as { jobs?: MediaJob[] };
    return parsed.jobs ?? [];
  } catch {
    return [];
  }
}

async function writeDb(jobs: MediaJob[]): Promise<void> {
  await mkdir(dirname(dbPath), { recursive: true });
  const tmp = `${dbPath}.${process.pid}.tmp`;
  await writeFile(tmp, JSON.stringify({ jobs }, null, 2), 'utf8');
  await rename(tmp, dbPath);
}

// In local mode there is no Supabase realtime, so progress stays in the process.
const localEvents = new EventEmitter();
localEvents.setMaxListeners(100);

/* --------------------------------------------------------------- broadcast */

type SenderChannel = ReturnType<SupabaseClient['channel']>;

// One subscribed channel per job topic. Supabase realtime only sends a
// broadcast from a channel after it has joined the topic, so each sender
// channel must be subscribed before use and reused for later progress events.
const senderChannels = new Map<string, Promise<SenderChannel>>();

function getSenderChannel(topic: string): Promise<SenderChannel> {
  const existing = senderChannels.get(topic);
  if (existing) return existing;

  const ready = new Promise<SenderChannel>((resolveChannel, reject) => {
    if (!supabase) {
      reject(new Error('Supabase not configured'));
      return;
    }

    const channel = supabase.channel(topic);
    let settled = false;

    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (senderChannels.get(topic) === ready) senderChannels.delete(topic);
      void supabase?.removeChannel(channel);
      reject(new Error(reason));
    };

    const timer = setTimeout(() => fail('Realtime channel subscribe timed out'), 5000);

    channel.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolveChannel(channel);
      } else if (status === 'TIMED_OUT' || status === 'CHANNEL_ERROR' || status === 'CLOSED') {
        fail(`Realtime channel ${status}`);
      }
    });
  });

  senderChannels.set(topic, ready);
  return ready;
}

/* ----------------------------------------------------------------- public */

/** Create a new media job and return its ID */
export async function createMediaJob(input: CreateMediaJobInput): Promise<string> {
  if (!supabase) {
    return withLock(async () => {
      const jobs = await readDb();
      const now = new Date().toISOString();
      const job: MediaJob = {
        id: randomUUID(),
        type: input.type,
        user_id: input.userId,
        project_id: input.projectId ?? null,
        prompt: input.prompt,
        options: input.options,
        input_images: input.inputImages ?? [],
        status: 'queued',
        progress: 0,
        status_message: null,
        result_urls: null,
        error: null,
        created_at: now,
        updated_at: now,
        completed_at: null,
        failed_at: null,
      };
      jobs.push(job);
      await writeDb(jobs);
      return job.id;
    });
  }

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
  if (!supabase) {
    return withLock(async () => (await readDb()).find((job) => job.id === jobId) ?? null);
  }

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
  if (!supabase) {
    return withLock(async () =>
      (await readDb())
        .filter((job) => job.user_id === userId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit),
    );
  }

  const { data, error } = await supabase
    .from(JOB_TABLE)
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return [];
  return data ?? [];
}

/** Get queued jobs in creation order (oldest first) */
export async function getQueuedMediaJobs(limit = 10): Promise<MediaJob[]> {
  if (!supabase) {
    return withLock(async () =>
      (await readDb())
        .filter((job) => job.status === 'queued')
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .slice(0, limit),
    );
  }

  const { data, error } = await supabase
    .from(JOB_TABLE)
    .select('*')
    .eq('status', 'queued')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) return [];
  return data ?? [];
}

/** Update job status and progress. Returns false if the job is missing or already finished. */
export async function updateMediaJobProgress(jobId: string, progress: MediaJobProgress): Promise<boolean> {
  if (!supabase) {
    const applied = await withLock(async () => {
      const jobs = await readDb();
      const job = jobs.find((item) => item.id === jobId);
      if (!job) return false;
      // A finished job is final. A late update must not overwrite it.
      if (job.status === 'complete' || job.status === 'failed') return false;

      job.status = progress.stage;
      job.progress = progress.progress;
      job.updated_at = new Date().toISOString();

      if (progress.message) job.status_message = progress.message;
      if (progress.resultUrls) job.result_urls = progress.resultUrls;
      if (progress.error) job.error = progress.error;
      if (progress.stage === 'complete') job.completed_at = new Date().toISOString();
      if (progress.stage === 'failed') job.failed_at = new Date().toISOString();

      await writeDb(jobs);
      return true;
    });

    if (applied) localEvents.emit(jobId, progress);
    return applied;
  }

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

  // Only update a job that is still running. A cancelled job is already
  // 'failed' and must stay that way.
  const { data, error } = await supabase
    .from(JOB_TABLE)
    .update(updates)
    .eq('id', jobId)
    .in('status', ['queued', 'processing', 'uploading'])
    .select('id');
  if (error) {
    console.error('Failed to update media job:', error);
    return false;
  }
  if (!data || data.length === 0) return false;

  // Broadcast progress via realtime
  await broadcastProgress(jobId, progress);
  return true;
}

/** Broadcast progress to subscribed clients */
async function broadcastProgress(jobId: string, progress: MediaJobProgress): Promise<void> {
  if (!supabase) return;

  const topic = `${PROGRESS_CHANNEL}:${jobId}`;
  const terminal = progress.stage === 'complete' || progress.stage === 'failed';

  try {
    const channel = await getSenderChannel(topic);
    const result = await channel.send({
      type: 'broadcast',
      event: 'progress',
      payload: { jobId, ...progress },
    });
    if (result !== 'ok') {
      console.error(`[MediaJobs] Progress broadcast failed for job ${jobId}: ${result}`);
    }
  } catch (error) {
    console.error(`[MediaJobs] Progress broadcast failed for job ${jobId}:`, error);
  } finally {
    // A finished job sends no more events, so release its sender channel.
    if (terminal) {
      const pending = senderChannels.get(topic);
      senderChannels.delete(topic);
      if (pending && supabase) {
        const client = supabase;
        pending.then((channel) => client.removeChannel(channel)).catch(() => undefined);
      }
    }
  }
}

/** Subscribe to job progress (for SSE/WebSocket) */
export function subscribeToJobProgress(jobId: string, callback: (progress: MediaJobProgress) => void): () => void {
  if (!supabase) {
    const listener = (progress: MediaJobProgress) => callback(progress);
    localEvents.on(jobId, listener);
    return () => {
      localEvents.off(jobId, listener);
    };
  }

  const channel = supabase.channel(`${PROGRESS_CHANNEL}:${jobId}`);
  let closed = false;

  channel.on('broadcast', { event: 'progress' }, ({ payload }) => {
    if (closed) return;
    if (payload?.jobId === jobId) {
      callback(payload as MediaJobProgress);
    }
  });

  channel.subscribe();

  return () => {
    if (closed) return;
    closed = true;
    void channel.unsubscribe();
  };
}

/** Mark job as complete with results. Returns false if the job was already finished. */
export async function completeMediaJob(jobId: string, resultUrls: string[]): Promise<boolean> {
  return updateMediaJobProgress(jobId, {
    stage: 'complete',
    progress: 100,
    message: 'Generation complete',
    resultUrls,
  });
}

/** Mark job as failed. Returns false if the job was already finished. */
export async function failMediaJob(jobId: string, error: string): Promise<boolean> {
  return updateMediaJobProgress(jobId, {
    stage: 'failed',
    progress: 0,
    message: 'Generation failed',
    error,
  });
}
