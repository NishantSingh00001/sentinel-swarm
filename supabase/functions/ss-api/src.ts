// Edge function (Deno). Authoritative: validates exploits and fixes, decides the winner, writes scores. Clients never write these tables.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { ROOM_IDS, buildRoom } from '../../../src/core/rooms.ts';
import { validateExploit, validateFix } from '../../../src/core/validate.ts';
import { probe, PROBE_HELP } from '../../../src/core/probe.ts';
import { points, ROUND_MS } from '../../../src/core/scoring.ts';

declare const Deno: any;
const URL = Deno.env.get('SUPABASE_URL'), SVC = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const db = createClient(URL, SVC, { auth: { persistSession: false } });
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'content-type': 'application/json' } });
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 12);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await db.auth.getUser(token);
  const user = u?.user; if (!user) return json({ error: 'Sign in first' }, 401);
  let body: any; try { const t = await req.text(); if (t.length > 4000) return json({ error: 'Too large' }, 413); body = JSON.parse(t); } catch { return json({ error: 'Bad JSON' }, 400); }
  const name = String(body.name || 'Agent').replace(/[^\w .-]/g, '').slice(0, 24) || 'Agent';

  /* rate limit: 120 calls per user per minute */
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await db.from('ss_calls').select('*', { count: 'exact', head: true }).eq('user_id', user.id).gte('at', since);
  if ((count ?? 0) >= 120) return json({ error: "Slow down" }, 429);
  await db.from('ss_calls').insert({ user_id: user.id });

  if (body.action === 'create_round') {
    const room = String(body.room || ''); if (!ROOM_IDS.includes(room)) return json({ error: 'Unknown room' }, 400);
    const { data: open } = await db.from('ss_rounds').select('id').eq('room_key', room).is('winner', null).gt('ends_at', new Date().toISOString()).limit(1);
    if (open && open.length) return json({ round_id: open[0].id });
    const salt = rid() + rid(), id = crypto.randomUUID();
    const ends = new Date(Date.now() + ROUND_MS).toISOString();
    const a = await db.from('ss_rounds').insert({ id, room_key: room, ends_at: ends, created_by: user.id }); if (a.error) return json({ error: 'Could not start' }, 500);
    await db.from('ss_secrets').insert({ round_id: id, salt });
    return json({ round_id: id });
  }

  const { data: round } = await db.from('ss_rounds').select('id,room_key,started_at,ends_at,winner').eq('id', String(body.round_id || '')).maybeSingle();
  if (!round) return json({ error: 'No such round' }, 404);
  const { data: sec } = await db.from('ss_secrets').select('salt').eq('round_id', round.id).maybeSingle();
  const salt = sec?.salt as string;

  if (body.action === 'get_challenge') {
    const room = buildRoom(round.room_key, salt);
    return json({ id: room.id, title: room.title, vuln: room.vuln, files: room.files, file: room.file, line: room.line, prompt: room.exploit.prompt, hint: room.hint, probe_help: PROBE_HELP[round.room_key], ends_at: round.ends_at });
  }

  if (body.action === 'probe') {
    if (Date.now() > new Date(round.ends_at).getTime()) return json({ ok: false, out: 'This round has ended.' });
    await db.from('ss_progress').upsert({ round_id: round.id, user_id: user.id, display_name: name }, { onConflict: 'round_id,user_id', ignoreDuplicates: true });
    const { data: pr } = await db.from('ss_progress').select('probe_count').eq('round_id', round.id).eq('user_id', user.id).single();
    const r = probe(round.room_key, salt, String(body.input ?? ''), pr?.probe_count ?? 0);
    if (r.count) await db.from('ss_progress').update({ probe_count: r.count }).eq('round_id', round.id).eq('user_id', user.id);
    return json(r);
  }

  if (body.action === 'submit') {
    if (Date.now() > new Date(round.ends_at).getTime()) return json({ ok: false, reason: 'This round has ended.' });
    const kind = body.kind === 'fix' ? 'fix' : 'exploit';
    const text = String(body.payload ?? '');
    const v = kind === 'exploit' ? validateExploit(round.room_key, salt, text) : validateFix(round.room_key, salt, text);
    const col = kind === 'exploit' ? 'exploit_ok' : 'fix_ok';
    await db.from('ss_progress').upsert({ round_id: round.id, user_id: user.id, display_name: name }, { onConflict: 'round_id,user_id', ignoreDuplicates: true });
    if (!v.ok) return json({ ok: false, reason: v.reason });
    await db.from('ss_progress').update({ [col]: true }).eq('round_id', round.id).eq('user_id', user.id);
    const { data: p } = await db.from('ss_progress').select('exploit_ok,fix_ok,completed_at').eq('round_id', round.id).eq('user_id', user.id).single();
    if (p?.exploit_ok && p?.fix_ok && !p.completed_at) {
      const { count: done } = await db.from('ss_progress').select('*', { count: 'exact', head: true }).eq('round_id', round.id).not('completed_at', 'is', null);
      const rank = (done ?? 0) + 1, elapsed = Date.now() - new Date(round.started_at).getTime(), pts = points(elapsed, rank);
      await db.from('ss_progress').update({ completed_at: new Date().toISOString(), points: pts }).eq('round_id', round.id).eq('user_id', user.id);
      if (rank === 1) await db.from('ss_rounds').update({ winner: user.id, winner_name: name }).eq('id', round.id).is('winner', null);
      return json({ ok: true, reason: v.reason, complete: true, points: pts, rank });
    }
    return json({ ok: true, reason: v.reason, complete: false });
  }
  return json({ error: 'Unknown action' }, 400);
});
