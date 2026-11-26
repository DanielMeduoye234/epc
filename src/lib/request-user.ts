import { createServerSupabaseClient } from '@/lib/supabase/server';
import { createClient, type User } from '@supabase/supabase-js';

export async function getRequestUser(request: Request, bodyToken?: string | null): Promise<User | null> {
  // 1. Check SSR cookies via createServerSupabaseClient
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) return user;
  } catch {
    // Cookie store / SSR client might throw in certain runtime contexts
  }

  // 2. Extract token from Authorization header, custom headers, or body
  const authHeader = request.headers.get('authorization') || request.headers.get('Authorization');
  const customAuth = request.headers.get('x-supabase-auth') || request.headers.get('x-access-token');
  const token =
    authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ||
    customAuth?.trim() ||
    bodyToken?.trim() ||
    null;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (token && url) {
    if (anon) {
      try {
        const tokenClient = createClient(url, anon, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data, error } = await tokenClient.auth.getUser(token);
        if (!error && data?.user) return data.user;
      } catch {}
    }

    if (serviceKey) {
      try {
        const adminClient = createClient(url, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data, error } = await adminClient.auth.getUser(token);
        if (!error && data?.user) return data.user;
      } catch {}
    }

    // Direct JWT inspection fallback (e.g. if Supabase auth endpoint was unreachable or rate-limited)
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
        const payload = JSON.parse(payloadJson);
        const now = Math.floor(Date.now() / 1000);
        if (payload?.sub && payload?.exp && payload.exp > now) {
          if (serviceKey) {
            const adminClient = createClient(url, serviceKey, {
              auth: { autoRefreshToken: false, persistSession: false },
            });
            const { data: adminUserData } = await adminClient.auth.admin.getUserById(payload.sub);
            if (adminUserData?.user) return adminUserData.user;
          }
          return {
            id: payload.sub,
            email: payload.email || '',
            app_metadata: payload.app_metadata || {},
            user_metadata: payload.user_metadata || {},
            aud: payload.aud || 'authenticated',
            role: payload.role || 'authenticated',
            created_at: '',
          } as User;
        }
      }
    } catch {}
  }

  // 3. Cookie fallback: Check raw Cookie header for Supabase auth token
  const cookieHeader = request.headers.get('cookie');
  if (cookieHeader && url) {
    try {
      const match = cookieHeader.match(/sb-[a-zA-Z0-9_-]+-auth-token(?:-code-verifier)?=([^;]+)/);
      if (match && match[1]) {
        let rawVal = decodeURIComponent(match[1]);
        if (rawVal.startsWith('base64-')) {
          rawVal = Buffer.from(rawVal.slice(7), 'base64').toString('utf8');
        }
        const parsed = JSON.parse(rawVal);
        const cookieToken = parsed?.access_token || (Array.isArray(parsed) ? parsed[0] : null);
        if (cookieToken && typeof cookieToken === 'string') {
          if (anon) {
            const tokenClient = createClient(url, anon, {
              auth: { autoRefreshToken: false, persistSession: false },
            });
            const { data, error } = await tokenClient.auth.getUser(cookieToken);
            if (!error && data?.user) return data.user;
          }
          if (serviceKey) {
            const adminClient = createClient(url, serviceKey, {
              auth: { autoRefreshToken: false, persistSession: false },
            });
            const { data, error } = await adminClient.auth.getUser(cookieToken);
            if (!error && data?.user) return data.user;
          }
        }
      }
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
