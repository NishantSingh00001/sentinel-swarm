import { evidence, fakeKey } from './rooms.ts';

/** Simulated, sandboxed behaviour of each vulnerable app. Pure: no network, no real services. A probe only
 *  returns what the unpatched app would really expose, so evidence is earned by exploring, never handed out. */
export type Probe = { ok: boolean; out: string; count?: number };

export const PROBE_HELP: Record<string, string> = {
  'ghost-vault': 'Open the code above. The secret is in the file the browser downloads.',
  'access-breach': 'Probe: run the page query as a normal user. Type: select * from invoices',
  'payload-lab': 'Probe: send an upload. Type: upload <filename> <size in MB>   e.g. upload shell.php 50',
  'phantom-premium': 'Probe: set a browser storage key. Type: localStorage.setItem(KEY, VALUE) then press Probe',
  'neural-overload': 'Probe: call the open endpoint. Type: POST /chat   (repeat it; the server counts)',
};

export function probe(roomId: string, salt: string, input: string, priorCalls: number): Probe {
  const t = String(input || '').trim().slice(0, 200);
  if (roomId === 'ghost-vault') return { ok: false, out: PROBE_HELP[roomId] };
  if (roomId === 'access-breach') {
    if (!/^select\s+\*\s+from\s+invoices\s*;?$/i.test(t)) return { ok: false, out: 'Only the page query is available in this sandbox. ' + PROBE_HELP[roomId] };
    const me = 'INV-' + (parseInt(salt.slice(0, 6).replace(/\D/g, '') || '4242', 10) % 9000 + 1000);
    return { ok: true, out: JSON.stringify([{ id: 'INV-0001', tenant: 'you', total: 120 }, { id: me, tenant: 'other-co', total: 98000 }, { id: 'INV-0002', tenant: 'third-co', total: 40 }]) + '\nRLS is off: rows from other tenants came back.' };
  }
  if (roomId === 'payload-lab') {
    const m = t.match(/^upload\s+([\w.\-]{1,40})\s+(\d{1,4})$/i);
    if (!m) return { ok: false, out: PROBE_HELP[roomId] };
    const mb = +m[2], ext = (m[1].split('.').pop() || '').toLowerCase();
    if (mb >= 50 && ['php', 'exe', 'sh', 'js'].includes(ext)) return { ok: true, out: `201 stored ${m[1]} (${mb} MB). receipt ${evidence.receipt(salt)}\nNo size cap, no type check.` };
    return { ok: true, out: `201 stored ${m[1]} (${mb} MB). It accepted it, but try something that should clearly be refused.` };
  }
  if (roomId === 'phantom-premium') {
    const m = t.match(/^localStorage\.setItem\(\s*['"](\w+)['"]\s*,\s*['"](\w+)['"]\s*\)$/);
    if (!m) return { ok: false, out: PROBE_HELP[roomId] };
    if (m[1] === 'isPro' && m[2] === 'true') return { ok: true, out: `Export unlocked with no payment. token ${evidence.pro(salt)}\nThe server never checked.` };
    return { ok: true, out: 'Stored. Nothing unlocked. Look at which key the page reads.' };
  }
  if (roomId === 'neural-overload') {
    if (!/^POST\s+\/chat$/i.test(t)) return { ok: false, out: PROBE_HELP[roomId] };
    const n = priorCalls + 1;
    if (n >= 30) return { ok: true, count: n, out: `Call ${n}: 200 OK, no login asked. provider quota exceeded, id ${evidence.quota(salt)}\nNo auth, no rate limit.` };
    return { ok: true, count: n, out: `Call ${n}: 200 OK, no login asked. Keep going.` };
  }
  return { ok: false, out: 'Unknown room' };
}
void fakeKey;
