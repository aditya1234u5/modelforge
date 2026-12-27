import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './env';
import { AiError } from './lib/ai';
import { healthRouter } from './routes/health';
import { aiRouter } from './routes/ai';
import { projectsRouter } from './routes/projects';
import { mediaRouter } from './routes/media';
import { ValidationError } from './lib/validate';
import { startJobProcessor } from './lib/jobProcessor';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const app = express();

app.disable('x-powered-by');
app.use(compression());
app.use(express.json({ limit: '8mb' }));

// Same-origin in production; the Vite dev server proxies /api in development.
const allowedOrigins = new Set([
  env.appOrigin,
  'http://127.0.0.1:5180',
  'http://localhost:5180',
]);

app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use('/api/health', healthRouter);
app.use('/api/ai', aiRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/media', mediaRouter);

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Unknown API route.', code: 'not_found' });
});

const distDir = join(rootDir, 'dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
    res.sendFile(join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.status(200).json({
      ok: true,
      message: 'ModelForge API is running. Start the Vite dev server for the UI (npm run dev).',
    });
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const status =
    err instanceof ValidationError || err instanceof AiError
      ? err.status
      : typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
  const code =
    err instanceof ValidationError
      ? 'validation'
      : err instanceof AiError
        ? err.code
        : typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : 'internal';

  const message =
    err instanceof Error && status < 500
      ? err.message
      : err instanceof AiError || err instanceof ValidationError
        ? err.message
        : 'Something went wrong on the server.';

  if (status >= 500) {
    console.error('[api]', message, err instanceof Error ? err.stack : err);
  }

  if (res.headersSent) return;
  res.status(status).json({ error: message, code });
});

startJobProcessor();

app.listen(env.port, '127.0.0.1', () => {
  console.log(`[api] ModelForge API listening on http://127.0.0.1:${env.port}`);
  console.log(`[api] AI: ${env.ai.apiKey ? `${env.ai.model} via ${env.ai.baseUrl}` : 'not configured (set AI_API_KEY)'}`);
  console.log(`[api] Storage: ${env.supabase.configured ? 'Supabase' : 'local JSON (data/local-projects.json)'}`);
});
