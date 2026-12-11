// Vercel function: Discord interactions endpoint. Set DISCORD_PUBLIC_KEY in Vercel (public value, from the Discord developer portal).
// The bot signs in as its own anonymous Supabase user and calls the same ss-api as players. It holds no service key.
import { verifyDiscordSignature } from '../src/bot/verify.ts';
import { route, noMentions } from '../src/bot/commands.ts';

export const config = { api: { bodyParser: false } };
const SB = 'https://bsvkjzbivljblgikpezx.supabase.co', KEY = 'sb_publishable_yQJNXM82UcD5AnZMLTlHfA_hV2JtO9M', SITE = 'https://sentinel-swarm-pi.vercel.app';
let token = '', exp = 0; // reused while the function instance is warm, to avoid minting an anonymous user per command

async function session() {
  if (token && Date.now() < exp) return token;
  const r = await fetch(SB + '/auth/v1/signup', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: '{}' });
  const j: any = await r.json(); token = j.access_token; exp = Date.now() + 50 * 60_000; return token;
}
const reply = (content: string) => ({ type: 4, data: { content: content.slice(0, 1900), allowed_mentions: noMentions } });

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!verifyDiscordSignature({ rawBody: raw, signature: req.headers['x-signature-ed25519'], timestamp: req.headers['x-signature-timestamp'], publicKeyHex: process.env.DISCORD_PUBLIC_KEY })) return res.status(401).send('Invalid request signature');
  let i: any; try { i = JSON.parse(raw); } catch { return res.status(400).send('Malformed body'); }
  const act = route(i);
  if (!act) return res.status(200).json(reply('Unknown command.'));
  if (act.kind === 'ping') return res.status(200).json({ type: 1 });
  try {
    const t = await session();
    if (act.kind === 'start') {
      const r = await fetch(SB + '/functions/v1/ss-api', { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'create_round', room: act.room, name: 'DiscordBot' }) });
      const j: any = await r.json(); if (!j.round_id) return res.status(200).json(reply('Could not start a round right now.'));
      return res.status(200).json(reply(`Round open in **${act.room}**. First valid exploit plus correct one-line fix wins. Join: ${SITE}/?room=${act.room}`));
    }
    const r = await fetch(SB + '/rest/v1/ss_progress?select=display_name,points&completed_at=not.is.null&order=points.desc&limit=5', { headers: { apikey: KEY, authorization: 'Bearer ' + t } });
    const rows: any[] = await r.json();
    return res.status(200).json(reply(rows.length ? 'Leaderboard\n' + rows.map((x, n) => `${n + 1}. ${String(x.display_name).replace(/[^\w .-]/g, '')}: ${x.points}`).join('\n') : 'No completed rounds yet.'));
  } catch { return res.status(200).json(reply('Backend unavailable.')); }
}
