import { env } from '../env';
import type { GenerateResult } from '../../src/types';
import { buildGenerateMessages as buildMessages, buildImageMessages, buildRepairUser, buildReviewMessages } from './prompts';
import { sanitizeScad, stripFences } from './validate';

type TextPart = { type: 'text'; text: string };
type ImagePart = { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user';
  content: string | Array<TextPart | ImagePart>;
}

export class AiError extends Error {
  constructor(
    message: string,
    public status = 502,
    public code = 'ai_error',
  ) {
    super(message);
    this.name = 'AiError';
  }
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string | Array<{ type?: string; text?: string }> };
    finish_reason?: string;
  }>;
  error?: { message?: string; type?: string; code?: string };
}

// Anthropic-specific response format
interface AnthropicResponse {
  content?: Array<{ type: string; text: string }>;
  error?: { message?: string; type?: string };
}

export function aiStatus() {
  return {
    configured: Boolean(env.ai.apiKey),
    provider: env.ai.name,
    model: env.ai.model,
    visionModel: env.ai.visionModel,
  };
}

function readContent(choice: { message?: { content?: unknown } }): string {
  const raw = choice.message?.content;
  if (typeof raw === 'string') return raw;
  if (Array.isArray(raw)) {
    return raw.map((part) => (typeof part?.text === 'string' ? part.text : '')).join('\n');
  }
  return '';
}

function readAnthropicContent(response: AnthropicResponse): string {
  if (response.content && Array.isArray(response.content)) {
    return response.content.map((c) => c.text).join('\n');
  }
  return '';
}

async function chatOpenAI(messages: ChatMessage[], model: string): Promise<string> {
  if (!env.ai.apiKey) {
    throw new AiError(
      'AI generation is not configured. Add AI_API_KEY to .env (see .env.example) and restart the server.',
      503,
      'ai_not_configured',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);

  try {
    const response = await fetch(`${env.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.ai.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        max_tokens: env.ai.maxTokens,
        ...(env.ai.jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: controller.signal,
    });

    const text = await response.text();

    if (!response.ok) {
      let detail = text.slice(0, 400);
      try {
        const parsed = JSON.parse(text) as ChatCompletionResponse;
        detail = parsed.error?.message ?? detail;
      } catch {
        /* keep raw text */
      }
      if (response.status === 401 || response.status === 403) {
        throw new AiError('The AI provider rejected the API key. Check AI_API_KEY.', 502, 'ai_auth');
      }
      if (response.status === 402) {
        throw new AiError(
          'The AI provider account has no remaining balance. Top up the account, then try again.',
          402,
          'ai_payment_required',
        );
      }
      if (response.status === 429) {
        throw new AiError('The AI provider is rate limiting requests. Try again shortly.', 429, 'ai_rate_limit');
      }
      throw new AiError(`AI provider error (${response.status}): ${detail}`, 502, 'ai_provider');
    }

    let payload: ChatCompletionResponse;
    try {
      payload = JSON.parse(text) as ChatCompletionResponse;
    } catch {
      throw new AiError('The AI provider returned an unreadable response.', 502, 'ai_invalid_response');
    }

    if (payload.error?.message) {
      throw new AiError(`AI provider error: ${payload.error.message}`, 502, 'ai_provider');
    }

    const choice = payload.choices?.[0];
    if (!choice) throw new AiError('The AI provider returned no completion.', 502, 'ai_empty');
    if (choice.finish_reason === 'length') {
      throw new AiError(
        'The AI response was cut off before it finished. Raise AI_MAX_TOKENS or ask for a simpler model.',
        502,
        'ai_truncated',
      );
    }
    const content = readContent(choice);
    if (!content.trim()) throw new AiError('The AI returned an empty message.', 502, 'ai_empty');
    return content;
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiError('The AI request timed out. Try a simpler description.', 504, 'ai_timeout');
    }
    throw new AiError(
      `Could not reach the AI provider: ${error instanceof Error ? error.message : 'unknown error'}`,
      502,
      'ai_unreachable',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function chatAnthropic(messages: ChatMessage[], model: string): Promise<string> {
  if (!env.ai.apiKey) {
    throw new AiError(
      'AI generation is not configured. Add ANTHROPIC_API_KEY to .env and restart the server.',
      503,
      'ai_not_configured',
    );
  }

  // Convert messages to Anthropic format
  const systemMessage = messages.find((m) => m.role === 'system');
  const userMessages = messages.filter((m) => m.role === 'user');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);

  try {
    const response = await fetch(`${env.ai.baseUrl}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': env.ai.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: env.ai.maxTokens,
        temperature: 0.2,
        system: systemMessage ? (typeof systemMessage.content === 'string' ? systemMessage.content : '') : undefined,
        messages: userMessages.map((m) => ({
          role: 'user',
          content: typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image', source: { type: 'base64', media_type: 'image/png', data: p.image_url.url.split(',')[1] } })),
        })),
      }),
      signal: controller.signal,
    });

    const text = await response.text();

    if (!response.ok) {
      let detail = text.slice(0, 400);
      try {
        const parsed = JSON.parse(text) as AnthropicResponse;
        detail = parsed.error?.message ?? detail;
      } catch {
        /* keep raw text */
      }
      if (response.status === 401 || response.status === 403) {
        throw new AiError('The AI provider rejected the API key. Check ANTHROPIC_API_KEY.', 502, 'ai_auth');
      }
      if (response.status === 429) {
        throw new AiError('The AI provider is rate limiting requests. Try again shortly.', 429, 'ai_rate_limit');
      }
      throw new AiError(`AI provider error (${response.status}): ${detail}`, 502, 'ai_provider');
    }

    let payload: AnthropicResponse;
    try {
      payload = JSON.parse(text) as AnthropicResponse;
    } catch {
      throw new AiError('The AI provider returned an unreadable response.', 502, 'ai_invalid_response');
    }

    if (payload.error?.message) {
      throw new AiError(`AI provider error: ${payload.error.message}`, 502, 'ai_provider');
    }

    const content = readAnthropicContent(payload);
    if (!content.trim()) throw new AiError('The AI returned an empty message.', 502, 'ai_empty');
    return content;
  } catch (error) {
    if (error instanceof AiError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new AiError('The AI request timed out. Try a simpler description.', 504, 'ai_timeout');
    }
    throw new AiError(
      `Could not reach the AI provider: ${error instanceof Error ? error.message : 'unknown error'}`,
      502,
      'ai_unreachable',
    );
  } finally {
    clearTimeout(timer);
  }
}

async function chat(messages: ChatMessage[], model: string): Promise<string> {
  switch (env.ai.name) {
    case 'anthropic':
      return chatAnthropic(messages, model);
    case 'openai':
    case 'google':
    case 'openrouter':
    case 'deepseek':
    case 'custom':
    default:
      return chatOpenAI(messages, model);
  }
}

function extractJson(raw: string): unknown {
  const cleaned = stripFences(raw.trim());
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
  }
  throw new AiError('The AI response did not contain valid JSON. Try rephrasing the prompt.', 502, 'ai_bad_json');
}

export function normalizeGenerated(raw: unknown): GenerateResult {
  if (typeof raw !== 'object' || raw === null) {
    throw new AiError('The AI response was not a JSON object.', 502, 'ai_bad_json');
  }
  const obj = raw as Record<string, unknown>;

  if (typeof obj.error === 'string' && obj.error.trim()) {
    throw new AiError(`The model could not be built: ${obj.error.trim()}`, 422, 'ai_unbuildable');
  }
  if (typeof obj.code !== 'string' || !obj.code.trim()) {
    throw new AiError('The AI response did not include OpenSCAD code.', 502, 'ai_no_code');
  }

  const { code } = sanitizeScad(obj.code);
  const name = typeof obj.name === 'string' && obj.name.trim()
    ? obj.name.trim().slice(0, 80)
    : 'Generated model';
  const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 600) : '';
  const notes = Array.isArray(obj.notes)
    ? obj.notes.filter((n): n is string => typeof n === 'string').map((n) => n.slice(0, 240)).slice(0, 4)
    : [];

  return { name, summary, code, notes };
}

export async function generateFromPrompt(prompt: string, currentCode?: string): Promise<GenerateResult> {
  const { system, user } = buildMessages(prompt, currentCode);
  const raw = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    env.ai.model,
  );
  return normalizeGenerated(extractJson(raw));
}

export async function generateFromImage(imageDataUrl: string, prompt: string): Promise<GenerateResult> {
  const { system, user } = buildImageMessages(imageDataUrl, prompt);
  const raw = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    env.ai.visionModel,
  );
  return normalizeGenerated(extractJson(raw));
}

export async function repairModel(request: string, code: string, error: string): Promise<GenerateResult> {
  const { system } = buildMessages(request);
  const raw = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: buildRepairUser(request, code, error) },
    ],
    env.ai.model,
  );
  return normalizeGenerated(extractJson(raw));
}

export async function reviewModel(
  request: string,
  code: string,
  imageDataUrl: string,
): Promise<{ ok: boolean; result?: GenerateResult }> {
  const { system, user } = buildReviewMessages(request, code, imageDataUrl);
  const raw = await chat(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    env.ai.visionModel,
  );
  const parsed = extractJson(raw) as { ok?: unknown };
  if (parsed?.ok === true) return { ok: true };
  return { ok: false, result: normalizeGenerated(parsed) };
}
