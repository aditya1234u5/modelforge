import { Router } from 'express';
import type { ServerHealth } from '../../src/types';
import { aiStatus } from '../lib/ai';
import { authMode } from '../lib/auth';
import { store } from '../lib/store';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  const mode = authMode();
  const payload: ServerHealth = {
    ok: true,
    mode,
    auth: { provider: mode === 'cloud' ? 'supabase' : 'local', configured: mode === 'cloud' },
    ai: aiStatus(),
    storage: { provider: store.kind, configured: true },
  };
  res.json(payload);
});
