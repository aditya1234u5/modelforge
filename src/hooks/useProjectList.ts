import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectSummary } from '@/types';
import { api } from '@/lib/api';

export function useProjectList(userId: string | undefined) {
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProjects([]);
      return;
    }
    setLoading(true);
    try {
      const list = await api.listProjects();
      if (mounted.current) {
        setProjects(list);
        setError(null);
      }
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : 'Could not load projects.');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { projects, loading, error, refresh };
}
