import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createClient, type User } from '@supabase/supabase-js';

export async function getRequestUser(request: Request): Promise<User | null> {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user;
  } catch {
    // Cookie store / SSR client might throw in certain runtime contexts
  }

  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  const token = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url) return null;

  if (anon) {
    try {
      const tokenClient = createClient(url, anon, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await tokenClient.auth.getUser(token);
      if (!error && data?.user) return data.user;
    } catch {}
  }

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (serviceKey) {
    try {
      const adminClient = createClient(url, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await adminClient.auth.getUser(token);
      if (!error && data?.user) return data.user;
    } catch {}
  }

  return null;
}

export const SELF_SIGNUP_ROLES = ['super_admin', 'shepherd', 'recorder'] as const;
export type SelfSignupRole = (typeof SELF_SIGNUP_ROLES)[number];

export function parseSignupRole(value: unknown): SelfSignupRole | null {
  if (typeof value !== 'string') return null;
  return SELF_SIGNUP_ROLES.includes(value as SelfSignupRole) ? (value as SelfSignupRole) : null;
}
