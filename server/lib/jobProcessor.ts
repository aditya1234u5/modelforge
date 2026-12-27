import {
  getMediaJob,
  getQueuedMediaJobs,
  updateMediaJobProgress,
  completeMediaJob,
  failMediaJob,
} from './mediaJobs.js';
import { generateImage } from './fal.js';
import type { MediaJob } from '../types/mediaJobs.js';

let isProcessing = false;
let pollInterval: NodeJS.Timeout | null = null;

const POLL_INTERVAL_MS = 3000;
const MAX_CONCURRENT_JOBS = 2;

interface ProcessingJob {
  job: MediaJob;
  abortController: AbortController;
}

const processingJobs = new Map<string, ProcessingJob>();
// Jobs claimed by a processJob call, including ones still loading their row.
// This stops the poller and an API route from processing the same job twice.
const claimedJobs = new Set<string>();

/** Start the job processor */
export function startJobProcessor(): void {
  if (isProcessing) return;
  isProcessing = true;

  console.log('[JobProcessor] Started');

  pollInterval = setInterval(() => {
    processQueuedJobs().catch((err: unknown) => {
      console.error('[JobProcessor] Poll failed:', err);
    });
  }, POLL_INTERVAL_MS);

  // Process immediately on start
  processQueuedJobs().catch(console.error);
}

/** Stop the job processor */
export function stopJobProcessor(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
  isProcessing = false;
  console.log('[JobProcessor] Stopped');
}

/** Get count of currently processing jobs */
export function getProcessingCount(): number {
  return processingJobs.size;
}

/** Check if a job is being processed */
export function isJobProcessing(jobId: string): boolean {
  return processingJobs.has(jobId) || claimedJobs.has(jobId);
}

/** Abort a processing job. The job stays in the map until processJob exits. */
export function abortJob(jobId: string): boolean {
  const processing = processingJobs.get(jobId);
  if (!processing) return false;
  processing.abortController.abort();
  return true;
}

/** Pick up queued jobs when there is free capacity */
async function processQueuedJobs(): Promise<void> {
  if (processingJobs.size >= MAX_CONCURRENT_JOBS) return;

  const jobs = await getQueuedMediaJobs(MAX_CONCURRENT_JOBS);
  for (const job of jobs) {
    if (processingJobs.size >= MAX_CONCURRENT_JOBS) break;
    if (claimedJobs.has(job.id)) continue;

    processJob(job.id).catch((err: unknown) => {
      console.error(`[JobProcessor] Job ${job.id} processing error:`, err);
    });
  }
}

/** Process a single media job (called from API route or poller) */
export async function processJob(jobId: string): Promise<void> {
  if (claimedJobs.has(jobId)) {
    console.log(`[JobProcessor] Job ${jobId} is already handled`);
    return;
  }
  claimedJobs.add(jobId);

  try {
    const job = await getMediaJob(jobId);
    if (!job) {
      console.error(`[JobProcessor] Job ${jobId} not found`);
      return;
    }

    if (job.status !== 'queued') {
      console.log(`[JobProcessor] Job ${jobId} already ${job.status}`);
      return;
    }

    if (processingJobs.size >= MAX_CONCURRENT_JOBS) {
      await updateMediaJobProgress(jobId, {
        stage: 'queued',
        progress: 0,
        message: 'Waiting for available worker...',
      });
      // Will be picked up by next poll
      return;
    }

    // Register the job before the first update, so a cancel request can find it.
    const abortController = new AbortController();
    processingJobs.set(jobId, { job, abortController });

    try {
      // If the job was cancelled before this write, the update is skipped
      // and the job must not run.
      const started = await updateMediaJobProgress(jobId, {
        stage: 'processing',
        progress: 5,
        message: 'Starting generation...',
      });
      if (!started) return;

      let resultUrls: string[] = [];

      switch (job.type) {
        case 'image_generation':
          resultUrls = await generateImage(
            job.options,
            job.prompt,
            (progress, message) => {
              updateMediaJobProgress(jobId, {
                stage: 'processing',
                progress,
                message,
              }).catch(console.error);
            },
            abortController.signal,
          );
          break;

        case 'image_to_cad':
          // TODO: Implement image-to-CAD pipeline
          throw new Error('Image-to-CAD not yet implemented');

        case 'mesh_generation':
          // TODO: Implement mesh generation pipeline
          throw new Error('Mesh generation not yet implemented');

        default:
          throw new Error(`Unknown job type: ${job.type}`);
      }

      if (abortController.signal.aborted) {
        throw new Error('Aborted');
      }

      await updateMediaJobProgress(jobId, {
        stage: 'uploading',
        progress: 95,
        message: 'Finalizing...',
      });

      // A cancelled job is already 'failed', so this write is skipped.
      const completed = await completeMediaJob(jobId, resultUrls);
      if (!completed) {
        console.log(`[JobProcessor] Job ${jobId} was cancelled before completion`);
      }
    } catch (error) {
      if (abortController.signal.aborted) {
        // The cancel route marks the job failed with the same values. This
        // write is a fallback; it is skipped if the route wrote first.
        await updateMediaJobProgress(jobId, {
          stage: 'failed',
          progress: 0,
          message: 'Cancelled',
          error: 'Cancelled by user',
        });
      } else {
        const message = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[JobProcessor] Job ${jobId} failed:`, error);
        await failMediaJob(jobId, message);
      }
    } finally {
      processingJobs.delete(jobId);
    }
  } finally {
    claimedJobs.delete(jobId);
  }
}
