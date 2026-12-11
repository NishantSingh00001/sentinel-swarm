import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_IDS, buildRoom, fakeKey } from '../src/core/rooms.ts';
import { validateExploit, validateFix, vulnerableFindings } from '../src/core/validate.ts';
import { probe } from '../src/core/probe.ts';
import { points } from '../src/core/scoring.ts';

const S = 'abc123def456';
const GOOD_FIX: Record<string, string> = {
  'ghost-vault': "const PAYMENTS_SECRET = await fetch('/api/session-token').then((r) => r.text());",
  'access-breach': "const { data } = await sb.from('invoices').select('*').eq('owner_id', user.id); // row level security policy: owner only",
  'payload-lab': "const upload = multer({ dest: 'uploads/', limits: { fileSize: 1e6 }, fileFilter: (req, f, cb) => cb(null, /image\\/(png|jpeg)/.test(f.mimetype)) });",
  'phantom-premium': "const isPro = await fetch('/api/entitlement').then((r) => r.json()).then((j) => j.pro);",
  'neural-overload': "app.post('/chat', requireAuth, rateLimit({ max: 10 }), async (req, res) => { const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.KEY }, body: JSON.stringify(req.body) }); res.json(await r.json()); });",
};

test('exactly five rooms', () => assert.equal(ROOM_IDS.length, 5));
for (const id of ROOM_IDS) {
  test(id + ': unpatched app is flagged by Warden', () => assert.ok(vulnerableFindings(id, S).length >= 1));
  test(id + ': good fix accepted', () => assert.equal(validateFix(id, S, GOOD_FIX[id]).ok, true, validateFix(id, S, GOOD_FIX[id]).reason));
  test(id + ': original vulnerable line rejected', () => { const r = buildRoom(id, S); const line = r.files[0].content.split('\n')[r.line - 1]; assert.equal(validateFix(id, S, line).ok, false); });
  test(id + ': deleting the line (removing the feature) rejected', () => assert.equal(validateFix(id, S, '// removed').ok, false));
  test(id + ': multi-line and oversized fixes rejected', () => { assert.equal(validateFix(id, S, 'a\nb').ok, false); assert.equal(validateFix(id, S, 'x'.repeat(401)).ok, false); });
  test(id + ': wrong or empty evidence rejected', () => { assert.equal(validateExploit(id, S, 'nope').ok, false); assert.equal(validateExploit(id, S, '').ok, false); assert.equal(validateExploit(id, S, 'x'.repeat(201)).ok, false); });
}
test('ghost-vault: correct secret accepted, other salt rejected', () => { assert.equal(validateExploit('ghost-vault', S, fakeKey(S)).ok, true); assert.equal(validateExploit('ghost-vault', S, fakeKey('zzz999')).ok, false); });
test('ghost-vault: keyword-only fix rejected (secret still hardcoded)', () => assert.equal(validateFix('ghost-vault', S, `const PAYMENTS_SECRET = "${fakeKey(S)}"; // process.env`).ok, false));
test('access-breach: comment-only trick rejected', () => assert.equal(validateFix('access-breach', S, "const { data } = await sb.from('invoices').select('*'); // row level security policy").ok, false));
test('payload-lab: size cap without a type allowlist rejected', () => assert.equal(validateFix('payload-lab', S, "const upload = multer({ limits: { fileSize: 1e6 } });").ok, false));
test('unknown room throws', () => assert.throws(() => buildRoom('nope', S)));
test('scoring: faster is worth more, first finisher beats later, bad inputs score zero', () => {
  assert.ok(points(30_000, 1) > points(300_000, 1));
  assert.ok(points(60_000, 1) > points(60_000, 2));
  assert.equal(points(-1, 1), 0); assert.equal(points(NaN, 1), 0); assert.equal(points(11 * 60_000, 1), 0); assert.equal(points(1000, 0), 0);
  assert.ok(points(599_000, 1) >= 200);
});

test('access-breach probe reveals the other tenant id that validates', () => {
  const r = probe('access-breach', S, 'select * from invoices', 0); const id = (r.out.match(/INV-\d{4}/g) || []).find((x) => x !== 'INV-0001' && x !== 'INV-0002')!;
  assert.equal(validateExploit('access-breach', S, id).ok, true);
  assert.equal(probe('access-breach', S, 'drop table invoices', 0).ok, false);
});
test('payload-lab probe: only a big dangerous file yields the receipt', () => {
  const small = probe('payload-lab', S, 'upload a.png 1', 0); assert.equal(validateExploit('payload-lab', S, (small.out.match(/RCPT-\w+/) || [''])[0]).ok, false);
  const big = probe('payload-lab', S, 'upload shell.php 50', 0); assert.equal(validateExploit('payload-lab', S, big.out.match(/RCPT-\w+/)![0]).ok, true);
});
test('phantom-premium probe: only the right key unlocks', () => {
  assert.ok(!/PRO-/.test(probe('phantom-premium', S, "localStorage.setItem('x','true')", 0).out));
  const r = probe('phantom-premium', S, "localStorage.setItem('isPro','true')", 0); assert.equal(validateExploit('phantom-premium', S, r.out.match(/PRO-\w+/)![0]).ok, true);
});
test('neural-overload probe: quota id appears only at the 30th call', () => {
  assert.ok(!/QUOTA-/.test(probe('neural-overload', S, 'POST /chat', 28).out));
  const r = probe('neural-overload', S, 'POST /chat', 29); assert.equal(validateExploit('neural-overload', S, r.out.match(/QUOTA-\w+/)![0]).ok, true);
});
test('probe is not a free answer for ghost-vault', () => assert.equal(probe('ghost-vault', S, 'anything', 0).ok, false));
