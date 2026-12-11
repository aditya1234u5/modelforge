import { getMediaJob, updateMediaJobProgress, completeMediaJob, failMediaJob } from './mediaJobs.js';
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

/** Start the job processor */
export function startJobProcessor(): void {
  if (isProcessing) return;
  isProcessing = true;

  console.log('[JobProcessor] Started');

  pollInterval = setInterval(async () => {
    await processQueuedJobs();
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
  return processingJobs.has(jobId);
}

/** Abort a processing job */
export function abortJob(jobId: string): boolean {
  const processing = processingJobs.get(jobId);
  if (processing) {
    processing.abortController.abort();
    processingJobs.delete(jobId);
    return true;
  }
  return false;
}

async function processQueuedJobs(): Promise<void> {
  if (processingJobs.size >= MAX_CONCURRENT_JOBS) return;

  // In a real implementation, we'd fetch queued jobs from DB
  // For now, this is a placeholder - jobs are processed directly via API
  // The API route will call processJob directly
}

/** Process a single media job (called from API route) */
export async function processJob(jobId: string): Promise<void> {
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

  const abortController = new AbortController();
  processingJobs.set(jobId, { job, abortController });

  try {
    await updateMediaJobProgress(jobId, {
      stage: 'processing',
      progress: 5,
      message: 'Starting generation...',
    });

    let resultUrls: string[] = [];

    switch (job.type) {
      case 'image_generation':
        resultUrls = await generateImage(job.options, job.prompt, (progress, message) => {
          if (abortController.signal.aborted) throw new Error('Aborted');
          updateMediaJobProgress(jobId, {
            stage: 'processing',
            progress,
            message,
          }).catch(console.error);
        });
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

    await completeMediaJob(jobId, resultUrls);

  } catch (error) {
    if (error instanceof Error && error.message === 'Aborted') {
      await updateMediaJobProgress(jobId, {
        stage: 'failed',
        progress: 0,
        message: 'Cancelled',
        error: 'Job was cancelled',
      });
    } else {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error(`[JobProcessor] Job ${jobId} failed:`, error);
      await failMediaJob(jobId, message);
    }
  } finally {
    processingJobs.delete(jobId);
  }
}