import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Public values by design: access is enforced by RLS and the ss-api function, not by hiding these.
export const SB_URL = 'https://bsvkjzbivljblgikpezx.supabase.co';
export const SB_KEY = 'sb_publishable_yQJNXM82UcD5AnZMLTlHfA_hV2JtO9M';
export const sb: SupabaseClient = createClient(SB_URL, SB_KEY, { auth: { persistSession: true, storageKey: 'swarm-auth' } });

export async function signIn(): Promise<{ id: string; name: string }> {
  let { data } = await sb.auth.getSession();
  if (!data.session) { const r = await sb.auth.signInAnonymously(); if (r.error) throw r.error; data = { session: r.data.session } as any; }
  const id = data.session!.user.id;
  const name = 'Agent-' + id.slice(0, 4).toUpperCase();
  return { id, name };
}

export async function api(body: Record<string, unknown>): Promise<any> {
  const { data } = await sb.auth.getSession();
  const r = await fetch(SB_URL + '/functions/v1/ss-api', { method: 'POST', headers: { 'content-type': 'application/json', apikey: SB_KEY, authorization: 'Bearer ' + data.session?.access_token }, body: JSON.stringify(body) });
  return r.json();
}
