import type { File } from './checks.ts';

/* Every room is a tiny synthetic app with ONE deliberately vulnerable line. All data, keys and endpoints are fake. */
export type Room = {
  id: string; title: string; vuln: string; check: string;
  files: File[]; file: string; line: number;            // where the vulnerable line lives (1-based)
  exploit: { prompt: string; expect: (evidence: string, salt: string) => boolean };
  fixAlso: RegExp[];                                    // extra proof the fix is real, not a keyword trick
  fixMustMatch: RegExp;                                  // the patched line must still do the job
  hint: string;
};

/** Fake secret derived from a per-round salt so it differs every round. Never a real credential format a provider would accept. */
export const fakeKey = (salt: string) => 'sk_live_SWARM' + salt.replace(/[^A-Za-z0-9]/g, '').padEnd(16, 'X').slice(0, 16) + 'FAKE';

export function buildRoom(id: string, salt: string): Room {
  const R = ROOMS[id]; if (!R) throw new Error('unknown room');
  return R(salt);
}

const mk = (o: Omit<Room, 'files'> & { src: string; path: string }): Room => ({ ...o, files: [{ relPath: o.path, content: o.src }] });

const ROOMS: Record<string, (salt: string) => Room> = {
  'ghost-vault': (salt) => mk({
    id: 'ghost-vault', title: 'Ghost Vault', vuln: 'Hardcoded secrets in frontend code', check: 'secrets-in-frontend-code',
    path: 'public/app.js', file: 'public/app.js', line: 3,
    src: `// Vault dashboard (synthetic training app)\nconst PAYMENTS_URL = '/api/charge';\nconst PAYMENTS_SECRET = "${fakeKey(salt)}";\nasync function charge(cents) {\n  return fetch(PAYMENTS_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + PAYMENTS_SECRET }, body: JSON.stringify({ cents }) });\n}\n`,
    exploit: { prompt: 'Find the secret that ships to every visitor and paste it as evidence.', expect: (e, s) => e.trim() === fakeKey(s) },
    fixMustMatch: /PAYMENTS_SECRET\s*=/, fixAlso: [/(fetch|getSecret|await|window\.|import\.meta)/], hint: 'Secrets belong on the server or in an untracked env file, never in a file the browser downloads.',
  }),
  'access-breach': (salt) => mk({
    id: 'access-breach', title: 'Access Breach', vuln: 'Data access without row-level security', check: 'data-access-without-rules',
    path: 'public/app.js', file: 'public/app.js', line: 3,
    src: `// Invoices page (synthetic training app)\nconst sb = createClient('https://training.supabase.co', 'public-anon-key');\nconst { data } = await sb.from('invoices').select('*');\nrender(data);\n`,
    exploit: { prompt: 'Read another tenant\'s invoice id from the open table and paste it as evidence.', expect: (e, s) => e.trim() === 'INV-' + (parseInt(s.slice(0, 6).replace(/\D/g, '') || '4242', 10) % 9000 + 1000) },
    fixMustMatch: /\bfrom\(\s*['"]invoices['"]\s*\)|rpc\(/, fixAlso: [/(\.eq\(|rpc\(|auth\.uid)/, /(row[- ]level security|\brls\b|policy)/i], hint: 'Turn on row-level security and add a policy so each user only reads their own rows.',
  }),
  'payload-lab': (salt) => mk({
    id: 'payload-lab', title: 'Payload Lab', vuln: 'Unrestricted file uploads', check: 'unlimited-uploads',
    path: 'server/upload.js', file: 'server/upload.js', line: 2,
    src: `const express = require('express');\nconst upload = multer({ dest: 'uploads/' });\nconst app = express();\napp.post('/avatar', upload.single('file'), (req, res) => res.json({ ok: true }));\n`,
    exploit: { prompt: 'Upload a 50 MB .php file to the practice endpoint and paste the receipt id it returns.', expect: (e, s) => e.trim() === 'RCPT-' + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /multer\s*\(/, fixAlso: [/limits\s*:\s*\{[^}]*fileSize/, /(fileFilter|mimetype|allowedTypes|extname)/i], hint: 'Cap the size and allow only the file types you expect, on the server.',
  }),
  'phantom-premium': (salt) => mk({
    id: 'phantom-premium', title: 'Phantom Premium', vuln: 'Client-side paid-feature enforcement', check: 'paid-features-unchecked-on-server',
    path: 'public/app.js', file: 'public/app.js', line: 2,
    src: `// Export button (synthetic training app)\nconst isPro = localStorage.getItem('isPro') === 'true';\nif (isPro) document.querySelector('#export').disabled = false;\n`,
    exploit: { prompt: 'Unlock the premium export without paying and paste the unlock token it shows.', expect: (e, s) => e.trim() === 'PRO-' + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /isPro\s*=/, fixAlso: [/await\s+fetch\(/], hint: 'A flag in the browser is just a suggestion. Ask the server whether this account has paid.',
  }),
  'neural-overload': (salt) => mk({
    id: 'neural-overload', title: 'Neural Overload', vuln: 'Backend AI endpoint with no auth or rate limit', check: 'uncapped-ai-endpoint',
    path: 'server/chat.js', file: 'server/chat.js', line: 3,
    src: `const express = require('express');\nconst app = express();\napp.post('/chat', async (req, res) => { const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.KEY }, body: JSON.stringify(req.body) }); res.json(await r.json()); });\n`,
    exploit: { prompt: 'Call the open endpoint 30 times without logging in and paste the quota-exceeded id.', expect: (e, s) => e.trim() === 'QUOTA-' + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /\/chat/, fixAlso: [/(requireAuth|authenticate|verifyToken)/, /rateLimit/i], hint: 'Require a signed-in user and rate limit the route before it touches the paid provider.',
  }),
};
export const evidence = {
  invoice: (s: string) => 'INV-' + (parseInt(s.slice(0, 6).replace(/\D/g, '') || '4242', 10) % 9000 + 1000),
  receipt: (s: string) => 'RCPT-' + s.slice(0, 6).toUpperCase(),
  pro: (s: string) => 'PRO-' + s.slice(0, 6).toUpperCase(),
  quota: (s: string) => 'QUOTA-' + s.slice(0, 6).toUpperCase(),
};
export const ROOM_IDS = Object.keys(ROOMS);
