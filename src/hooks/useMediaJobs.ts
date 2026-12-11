import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { MediaJob, MediaJobProgress, MediaModelsResponse, ImageGenerationOptions, QualityTier, AspectRatioOption } from '@/types';

interface UseMediaJobsOptions {
  autoFetch?: boolean;
  limit?: number;
}

export function useMediaJobs({ autoFetch = true, limit = 20 }: UseMediaJobsOptions = {}) {
  const [jobs, setJobs] = useState<MediaJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get<{ jobs: MediaJob[] }>('/media/jobs', { params: { limit } });
      setJobs(response.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch jobs');
    } finally {
      setLoading(false);
    }
  }, [limit]);

  useEffect(() => {
    if (autoFetch) fetchJobs();
  }, [autoFetch, fetchJobs]);

  return { jobs, loading, error, refetch: fetchJobs };
}

export function useGenerateImage() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (
    prompt: string,
    options: ImageGenerationOptions,
    projectId?: string
  ): Promise<string> => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post<{ jobId: string }>('/media/generate-image', {
        prompt,
        options,
        projectId,
      });
      return response.jobId;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { generate, loading, error };
}

export function useGenerateImageSync() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(async (
    prompt: string,
    options: ImageGenerationOptions
  ): Promise<string[]> => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.post<{ urls: string[] }>('/media/generate-image-sync', {
        prompt,
        options,
      });
      return response.urls;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Generation failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { generate, loading, error };
}

export function useJobProgress(jobId: string | null) {
  const [progress, setProgress] = useState<MediaJobProgress | null>(null);
  const [connected, setConnected] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!jobId) {
      setProgress(null);
      return;
    }

    setProgress({ stage: 'queued', progress: 0 });

    const es = new EventSource(`${import.meta.env.VITE_API_URL || ''}/api/media/jobs/${jobId}/progress`, {
      withCredentials: true,
    });
    eventSourceRef.current = es;

    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);

    es.addEventListener('progress', (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'progress') {
          setProgress(data);
        } else if (data.type === 'status') {
          setProgress({
            stage: data.status,
            progress: data.progress,
            message: data.message,
            resultUrls: data.resultUrls,
            error: data.error,
          });
        }
      } catch {
        // Ignore parse errors
      }
    });

    return () => {
      es.close();
      eventSourceRef.current = null;
      setConnected(false);
    };
  }, [jobId]);

  return { progress, connected };
}

export function useMediaModels() {
  const [models, setModels] = useState<MediaModelsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    api.get<MediaModelsResponse>('/media/models')
      .then(res => { if (mounted) setModels(res); })
      .catch(err => { if (mounted) setError(err instanceof Error ? err.message : 'Failed to load models'); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  return { models, loading, error };
}

export function useCancelJob() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = useCallback(async (jobId: string): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      await api.post(`/media/jobs/${jobId}/cancel`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cancel failed';
      setError(message);
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  return { cancel, loading, error };
}

// Helper to get default options
export function getDefaultImageOptions(): ImageGenerationOptions {
  return {
    quality: 'quality',
    aspectRatio: '1:1',
    count: 1,
    safetyChecker: true,
  };
}

export function getQualityTiers(models: MediaModelsResponse | null): QualityTier[] {
  return models?.qualityTiers || [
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
  ];
}

export function getAspectRatios(models: MediaModelsResponse | null): AspectRatioOption[] {
  return models?.aspectRatios || [
    { id: '1:1', name: 'Square', size: '1024x1024' },
    { id: '16:9', name: 'Landscape', size: '1344x768' },
    { id: '9:16', name: 'Portrait', size: '768x1344' },
    { id: '4:3', name: 'Landscape 4:3', size: '1152x864' },
    { id: '3:4', name: 'Portrait 4:3', size: '864x1152' },
  ];
}