import 'dotenv/config';

const num = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const trim = (value: string | undefined): string => (value ?? '').trim();

const supabaseUrl = trim(process.env.SUPABASE_URL);
const serviceKey = trim(process.env.SUPABASE_SERVICE_ROLE_KEY);

type AIProvider = 'openai' | 'anthropic' | 'google' | 'openrouter' | 'deepseek' | 'custom' | 'fal';

interface AIProviderConfig {
  name: AIProvider;
  apiKey: string;
  baseUrl: string;
  model: string;
  visionModel: string;
  jsonMode: boolean;
  timeoutMs: number;
  maxTokens: number;
}

// Provider-specific defaults
const PROVIDER_DEFAULTS: Record<AIProvider, Partial<AIProviderConfig>> = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o',
    jsonMode: true,
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-20241022',
    visionModel: 'claude-3-5-sonnet-20241022',
    jsonMode: false, // Anthropic doesn't support JSON mode directly
  },
  google: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-1.5-flash',
    visionModel: 'gemini-1.5-flash',
    jsonMode: true,
  },
  openrouter: {
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'anthropic/claude-3.5-sonnet',
    visionModel: 'anthropic/claude-3.5-sonnet',
    jsonMode: true,
  },
  deepseek: {
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    visionModel: 'deepseek-chat',
    jsonMode: true,
  },
  custom: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    visionModel: 'gpt-4o-mini',
    jsonMode: true,
  },
  fal: {
    baseUrl: 'https://fal.ai/api',
    model: 'fal-ai/flux-pro/v1.1',
    visionModel: 'fal-ai/flux-pro/v1.1',
    jsonMode: false,
  },
};

function getProviderConfig(): AIProviderConfig {
  const provider = (trim(process.env.AI_PROVIDER) as AIProvider) || 'openai';
  const defaults = PROVIDER_DEFAULTS[provider] || PROVIDER_DEFAULTS.custom;

  return {
    name: provider,
    apiKey: trim(process.env.AI_API_KEY) || trim(process.env.ANTHROPIC_API_KEY) || trim(process.env.GOOGLE_API_KEY) || trim(process.env.OPENROUTER_API_KEY) || trim(process.env.FAL_API_KEY) || '',
    baseUrl: (trim(process.env.AI_BASE_URL) || defaults.baseUrl || '').replace(/\/+$/, ''),
    model: trim(process.env.AI_MODEL) || defaults.model || 'gpt-4o-mini',
    visionModel: trim(process.env.AI_VISION_MODEL) || trim(process.env.AI_MODEL) || defaults.visionModel || 'gpt-4o-mini',
    jsonMode: (process.env.AI_JSON_MODE ?? (defaults.jsonMode ? 'true' : 'false')).toLowerCase() !== 'false',
    timeoutMs: num(process.env.AI_TIMEOUT_MS, 120_000),
    maxTokens: num(process.env.AI_MAX_TOKENS, 8000),
  };
}

export const env = {
  port: num(process.env.PORT, 8787),
  appOrigin: trim(process.env.APP_ORIGIN) || 'http://127.0.0.1:5180',
  ai: getProviderConfig(),
  gencad: {
    url: trim(process.env.GENCAD_URL) || 'http://localhost:8000',
    get enabled(): boolean {
      return Boolean(trim(process.env.GENCAD_URL)) || true; // Enabled by default for local
    }
  },
  textToCad: {
    url: trim(process.env.TEXT_TO_CAD_URL) || 'http://localhost:8001',
    get enabled(): boolean {
      return Boolean(trim(process.env.TEXT_TO_CAD_URL)) || true; // Enabled by default for local
    }
  },
  fal: {
    apiKey: trim(process.env.FAL_API_KEY),
    get enabled(): boolean {
      return Boolean(trim(process.env.FAL_API_KEY));
    }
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