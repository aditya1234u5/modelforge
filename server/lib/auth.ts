import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Request } from 'express';
import { env } from '../env';
import { HttpError } from './http';

export interface AuthContext {
  userId: string;
  email: string | null;
  mode: 'cloud' | 'local';
}

let adminClient: SupabaseClient | null = null;

/** Service-role client. Never serialized to the browser. */
export function supabaseAdmin(): SupabaseClient {
  if (!env.supabase.configured) {
    throw new HttpError('Supabase is not configured on the server.', 503, 'supabase_not_configured');
  }
  if (!adminClient) {
    adminClient = createClient(env.supabase.url, env.supabase.serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return adminClient;
}

export function authMode(): 'cloud' | 'local' {
  return env.supabase.configured ? 'cloud' : 'local';
}

/**
 * Resolves the caller. In local mode (no Supabase configured) the app runs as a
 * single local workspace so the whole flow still works without cloud setup.
 */
export async function authenticate(req: Request): Promise<AuthContext> {
  if (authMode() === 'local') {
    return { userId: 'local-user', email: null, mode: 'local' };
  }

  const header = req.headers.authorization ?? '';
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : '';
  if (!token) throw new HttpError('Sign in to continue.', 401, 'unauthenticated');

  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new HttpError('Your session has expired. Sign in again.', 401, 'invalid_session');

  return { userId: data.user.id, email: data.user.email ?? null, mode: 'cloud' };
}
