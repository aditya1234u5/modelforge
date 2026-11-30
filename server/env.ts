import 'dotenv/config';

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const trim = (value: string | undefined): string => (value ?? '').trim();

const supabaseUrl = trim(process.env.SUPABASE_URL);
const serviceKey = trim(process.env.SUPABASE_SERVICE_ROLE_KEY);

export const env = {
  port: num(process.env.PORT, 8787),
  appOrigin: trim(process.env.APP_ORIGIN) || 'http://127.0.0.1:5180',
  ai: {
    apiKey: trim(process.env.AI_API_KEY),
    baseUrl: (trim(process.env.AI_BASE_URL) || 'https://api.openai.com/v1').replace(/\/+$/, ''),
    model: trim(process.env.AI_MODEL) || 'gpt-4o-mini',
    visionModel: trim(process.env.AI_VISION_MODEL) || trim(process.env.AI_MODEL) || 'gpt-4o-mini',
    jsonMode: (process.env.AI_JSON_MODE ?? 'true').toLowerCase() !== 'false',
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 120_000),
    maxTokens: num(process.env.AI_MAX_TOKENS, 8000),
  },
  supabase: {
    url: supabaseUrl,
    anonKey: trim(process.env.SUPABASE_ANON_KEY),
    serviceKey,
    get configured(): boolean {
      return Boolean(supabaseUrl && serviceKey);
    },
  },
};

export type Env = typeof env;
