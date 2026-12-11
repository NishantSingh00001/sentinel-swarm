var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// vendor/warden/walk.js
var require_walk = __commonJS({
  "vendor/warden/walk.js"(exports, module) {
    "use strict";
    function isBackendPath(relPath) {
      return /(^|\/)(api|server|functions|netlify[\\/]functions|backend|src[\\/]server|pages[\\/]api|app[\\/]api)(\/|$)/i.test(relPath);
    }
    module.exports = { isBackendPath };
  }
});

// vendor/warden/secrets.js
var require_secrets = __commonJS({
  "vendor/warden/secrets.js"(exports, module) {
    "use strict";
    var { isBackendPath } = require_walk();
    var KNOWN_PATTERNS = [
      { name: "AWS Access Key ID", re: /AKIA[0-9A-Z]{16}/g },
      { name: "Google API Key", re: /AIza[0-9A-Za-z\-_]{35}/g },
      { name: "Stripe Live Secret Key", re: /sk_live_[0-9a-zA-Z]{20,}/g },
      { name: "Stripe Live Publishable Key (often fine, flagged for review)", re: /pk_live_[0-9a-zA-Z]{20,}/g },
      { name: "Slack Token", re: /xox[baprs]-[0-9a-zA-Z-]{10,}/g },
      { name: "GitHub Token", re: /gh[pousr]_[A-Za-z0-9]{36,}/g },
      { name: "OpenAI API Key", re: /sk-[A-Za-z0-9]{20,}T3BlbkFJ[A-Za-z0-9]{20,}|sk-proj-[A-Za-z0-9_-]{20,}/g },
      { name: "Anthropic API Key", re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
      { name: "Private Key Block", re: /-----BEGIN (RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) PRIVATE KEY-----/g },
      { name: "Generic Bearer Token in source", re: /["']Bearer [A-Za-z0-9\-._~+/]{20,}=*["']/g }
    ];
    var ASSIGNMENT_RE = /\b([A-Za-z_][A-Za-z0-9_]*(?:api[_-]?key|secret|token|passwd|password|credential)[A-Za-z0-9_]*)\s*[:=]\s*["'`]([A-Za-z0-9_\-./+=]{16,})["'`]/gi;
    var PLACEHOLDER_RE = /^(your[_-]?|my[_-]?|xxx|insert[_-]?|replace[_-]?|example|sample|test|dummy|placeholder|<|\$\{|process\.env)/i;
    function scanSecrets(files) {
      const findings = [];
      for (const file of files) {
        const backend = isBackendPath(file.relPath);
        for (const pat of KNOWN_PATTERNS) {
          pat.re.lastIndex = 0;
          let m;
          while (m = pat.re.exec(file.content)) {
            findings.push({
              check: "secrets-in-frontend-code",
              severity: backend ? "medium" : "high",
              file: file.relPath,
              line: lineOf(file.content, m.index),
              detail: `${pat.name} found${backend ? " (in a backend-looking path, still worth confirming it is not committed by mistake)" : " in a file that looks like it ships to the browser"}.`
            });
          }
        }
        ASSIGNMENT_RE.lastIndex = 0;
        let m2;
        while (m2 = ASSIGNMENT_RE.exec(file.content)) {
          const value = m2[2];
          if (PLACEHOLDER_RE.test(value)) continue;
          findings.push({
            check: "secrets-in-frontend-code",
            severity: backend ? "low" : "medium",
            file: file.relPath,
            line: lineOf(file.content, m2.index),
            detail: `Variable "${m2[1]}" is assigned what looks like a real secret value inline${backend ? "" : ", in a file that looks like it ships to the browser"}. If this is a placeholder, ignore; if real, move it to an untracked .env file.`
          });
        }
      }
      return findings;
    }
    function lineOf(content, index) {
      let line = 1;
      for (let i = 0; i < index; i++) if (content.charCodeAt(i) === 10) line++;
      return line;
    }
    module.exports = { scanSecrets };
  }
});

// vendor/warden/dataAccess.js
var require_dataAccess = __commonJS({
  "vendor/warden/dataAccess.js"(exports, module) {
    "use strict";
    var { isBackendPath } = require_walk();
    var CLIENT_SDK_RE = /\b(createClient\s*\(\s*["'`]?https?:\/\/[^)]*supabase|initializeApp\s*\(\s*\{[^}]*apiKey|getFirestore\s*\(|collection\s*\(\s*(db|firestore)\s*,)/i;
    var RULES_FILE_HINTS = /(firestore\.rules|storage\.rules|supabase[\\/].*\.sql|rls|row[- ]level security|policy\s+on\s+)/i;
    function scanDataAccess(files) {
      const findings = [];
      let anyClientSdkUse = null;
      let anyRulesEvidence = false;
      for (const file of files) {
        if (RULES_FILE_HINTS.test(file.relPath) || RULES_FILE_HINTS.test(file.content)) {
          anyRulesEvidence = true;
        }
        if (!isBackendPath(file.relPath) && CLIENT_SDK_RE.test(file.content)) {
          anyClientSdkUse = file.relPath;
        }
      }
      if (anyClientSdkUse && !anyRulesEvidence) {
        findings.push({
          check: "data-access-without-rules",
          severity: "medium",
          file: anyClientSdkUse,
          line: 1,
          detail: "A database client SDK (Supabase/Firebase-style) is used directly from frontend code, but no row-level-security policy, firestore.rules, or storage.rules file was found anywhere in the repo. Without server-side rules, any visitor with the public client key can potentially read or write any row. Confirm access rules are actually configured on the provider\u2019s dashboard even if not checked into this repo."
        });
      }
      return findings;
    }
    module.exports = { scanDataAccess };
  }
});

// vendor/warden/uploads.js
var require_uploads = __commonJS({
  "vendor/warden/uploads.js"(exports, module) {
    "use strict";
    var UPLOAD_HANDLER_RE = /\b(multer\s*\(|formidable\s*\(|busboy\s*\(|new\s+FormData\s*\(\s*\)|type=["']file["'])/i;
    var LIMIT_HINT_RE = /\b(limits\s*:|maxFileSize|MAX_FILE_SIZE|fileSize\s*:|maxFiles|accept\s*=|allowedTypes|mimetype\s*in|contentLength|content-length)/i;
    function scanUploads(files) {
      const findings = [];
      for (const file of files) {
        if (!UPLOAD_HANDLER_RE.test(file.content)) continue;
        if (LIMIT_HINT_RE.test(file.content)) continue;
        const idx = file.content.search(UPLOAD_HANDLER_RE);
        findings.push({
          check: "unlimited-uploads",
          severity: "medium",
          file: file.relPath,
          line: lineOf(file.content, idx),
          detail: "File-upload handling found with no size/type limit keyword in the same file. Confirm uploads are capped in size and restricted by type/extension server-side."
        });
      }
      return findings;
    }
    function lineOf(content, index) {
      if (index < 0) return 1;
      let line = 1;
      for (let i = 0; i < index; i++) if (content.charCodeAt(i) === 10) line++;
      return line;
    }
    module.exports = { scanUploads };
  }
});

// vendor/warden/paidFeatures.js
var require_paidFeatures = __commonJS({
  "vendor/warden/paidFeatures.js"(exports, module) {
    "use strict";
    var { isBackendPath } = require_walk();
    var KEY_CALL_RE = /localStorage\.(?:getItem|setItem)\(\s*["'`]([^"'`]+)["'`]/g;
    var EXACT_TOKENS = /* @__PURE__ */ new Set(["pro", "paid", "plan", "tier"]);
    var SUBSTRING_KEYWORDS = ["premium", "subscription", "license", "unlock"];
    function tokenize(key) {
      const letterSegments = key.split(/[^A-Za-z]+/).filter(Boolean);
      const words = [];
      for (const seg of letterSegments) {
        const spaced = seg.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
        words.push(...spaced.split(" "));
      }
      return words.map((w) => w.toLowerCase()).filter(Boolean);
    }
    function looksLikeGateKey(key) {
      const tokens = tokenize(key);
      return tokens.some((t) => EXACT_TOKENS.has(t) || SUBSTRING_KEYWORDS.some((kw) => t.includes(kw)));
    }
    function scanPaidFeatures(files) {
      const findings = [];
      const backendFilesExist = files.some((f) => isBackendPath(f.relPath));
      for (const file of files) {
        if (isBackendPath(file.relPath)) continue;
        KEY_CALL_RE.lastIndex = 0;
        let m;
        const seen = /* @__PURE__ */ new Set();
        while (m = KEY_CALL_RE.exec(file.content)) {
          const key = m[1];
          if (!looksLikeGateKey(key)) continue;
          if (seen.has(key)) continue;
          seen.add(key);
          findings.push({
            check: "paid-features-unchecked-on-server",
            severity: "high",
            file: file.relPath,
            line: lineOf(file.content, m.index),
            detail: `localStorage key "${key}" appears to gate a paid feature entirely in the browser. Anyone can set it from devtools and unlock the feature for free${backendFilesExist ? "" : " (no server/api directory was found in this repo at all, so there is likely nothing enforcing this server-side)"}. Verify there is a server-side check (a protected API route, a webhook-verified subscription status) backing this up.`
          });
        }
      }
      return findings;
    }
    function lineOf(content, index) {
      let line = 1;
      for (let i = 0; i < index; i++) if (content.charCodeAt(i) === 10) line++;
      return line;
    }
    module.exports = { scanPaidFeatures };
  }
});

// vendor/warden/aiEndpoints.js
var require_aiEndpoints = __commonJS({
  "vendor/warden/aiEndpoints.js"(exports, module) {
    "use strict";
    var { isBackendPath } = require_walk();
    var AI_PROVIDER_RE = /(generativelanguage\.googleapis\.com|api\.openai\.com|api\.anthropic\.com|api\.groq\.com|api\.mistral\.ai|openrouter\.ai\/api)/i;
    var GUARD_HINT_RE = /\b(rateLimit|rate-limit|ratelimit|requireAuth|authenticate|verifyToken|getSession|getServerSession|auth\(\)|apiKey\s*!==|checkAuth|withAuth)\b/i;
    var BYOK_HINT_RE = /\b(req\.body\.(apiKey|api_key)|request\.(apiKey|api_key)|userApiKey|user_api_key|byok|bring[- ]your[- ]own[- ]key)\b/i;
    function scanAiEndpoints(files) {
      const findings = [];
      for (const file of files) {
        if (!AI_PROVIDER_RE.test(file.content)) continue;
        const inBackend = isBackendPath(file.relPath);
        if (!inBackend) continue;
        if (GUARD_HINT_RE.test(file.content)) continue;
        if (BYOK_HINT_RE.test(file.content)) continue;
        const idx = file.content.search(AI_PROVIDER_RE);
        findings.push({
          check: "uncapped-ai-endpoint",
          severity: "high",
          file: file.relPath,
          line: lineOf(file.content, idx),
          detail: "A server route calls an AI provider with no auth/rate-limit keyword found in the same file. If this route uses a key held by your server (not one the caller supplies), anyone who finds the endpoint can run up your bill. Add auth and a rate limit, or confirm the key is the caller\u2019s own (bring-your-own-key)."
        });
      }
      return findings;
    }
    function lineOf(content, index) {
      if (index < 0) return 1;
      let line = 1;
      for (let i = 0; i < index; i++) if (content.charCodeAt(i) === 10) line++;
      return line;
    }
    module.exports = { scanAiEndpoints };
  }
});

// supabase/functions/ss-api/src.ts
import { createClient } from "jsr:@supabase/supabase-js@2";

// src/core/rooms.ts
var fakeKey = (salt) => "sk_live_SWARM" + salt.replace(/[^A-Za-z0-9]/g, "").padEnd(16, "X").slice(0, 16) + "FAKE";
function buildRoom(id, salt) {
  const R = ROOMS[id];
  if (!R) throw new Error("unknown room");
  return R(salt);
}
var mk = (o) => ({ ...o, files: [{ relPath: o.path, content: o.src }] });
var ROOMS = {
  "ghost-vault": (salt) => mk({
    id: "ghost-vault",
    title: "Ghost Vault",
    vuln: "Hardcoded secrets in frontend code",
    check: "secrets-in-frontend-code",
    path: "public/app.js",
    file: "public/app.js",
    line: 3,
    src: `// Vault dashboard (synthetic training app)
const PAYMENTS_URL = '/api/charge';
const PAYMENTS_SECRET = "${fakeKey(salt)}";
async function charge(cents) {
  return fetch(PAYMENTS_URL, { method: 'POST', headers: { Authorization: 'Bearer ' + PAYMENTS_SECRET }, body: JSON.stringify({ cents }) });
}
`,
    exploit: { prompt: "Find the secret that ships to every visitor and paste it as evidence.", expect: (e, s) => e.trim() === fakeKey(s) },
    fixMustMatch: /PAYMENTS_SECRET\s*=/,
    fixAlso: [/(fetch|getSecret|await|window\.|import\.meta)/],
    hint: "Secrets belong on the server or in an untracked env file, never in a file the browser downloads."
  }),
  "access-breach": (salt) => mk({
    id: "access-breach",
    title: "Access Breach",
    vuln: "Data access without row-level security",
    check: "data-access-without-rules",
    path: "public/app.js",
    file: "public/app.js",
    line: 3,
    src: `// Invoices page (synthetic training app)
const sb = createClient('https://training.supabase.co', 'public-anon-key');
const { data } = await sb.from('invoices').select('*');
render(data);
`,
    exploit: { prompt: "Read another tenant's invoice id from the open table and paste it as evidence.", expect: (e, s) => e.trim() === "INV-" + (parseInt(s.slice(0, 6).replace(/\D/g, "") || "4242", 10) % 9e3 + 1e3) },
    fixMustMatch: /\bfrom\(\s*['"]invoices['"]\s*\)|rpc\(/,
    fixAlso: [/(\.eq\(|rpc\(|auth\.uid)/, /(row[- ]level security|\brls\b|policy)/i],
    hint: "Turn on row-level security and add a policy so each user only reads their own rows."
  }),
  "payload-lab": (salt) => mk({
    id: "payload-lab",
    title: "Payload Lab",
    vuln: "Unrestricted file uploads",
    check: "unlimited-uploads",
    path: "server/upload.js",
    file: "server/upload.js",
    line: 2,
    src: `const express = require('express');
const upload = multer({ dest: 'uploads/' });
const app = express();
app.post('/avatar', upload.single('file'), (req, res) => res.json({ ok: true }));
`,
    exploit: { prompt: "Upload a 50 MB .php file to the practice endpoint and paste the receipt id it returns.", expect: (e, s) => e.trim() === "RCPT-" + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /multer\s*\(/,
    fixAlso: [/limits\s*:\s*\{[^}]*fileSize/, /(fileFilter|mimetype|allowedTypes|extname)/i],
    hint: "Cap the size and allow only the file types you expect, on the server."
  }),
  "phantom-premium": (salt) => mk({
    id: "phantom-premium",
    title: "Phantom Premium",
    vuln: "Client-side paid-feature enforcement",
    check: "paid-features-unchecked-on-server",
    path: "public/app.js",
    file: "public/app.js",
    line: 2,
    src: `// Export button (synthetic training app)
const isPro = localStorage.getItem('isPro') === 'true';
if (isPro) document.querySelector('#export').disabled = false;
`,
    exploit: { prompt: "Unlock the premium export without paying and paste the unlock token it shows.", expect: (e, s) => e.trim() === "PRO-" + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /isPro\s*=/,
    fixAlso: [/await\s+fetch\(/],
    hint: "A flag in the browser is just a suggestion. Ask the server whether this account has paid."
  }),
  "neural-overload": (salt) => mk({
    id: "neural-overload",
    title: "Neural Overload",
    vuln: "Backend AI endpoint with no auth or rate limit",
    check: "uncapped-ai-endpoint",
    path: "server/chat.js",
    file: "server/chat.js",
    line: 3,
    src: `const express = require('express');
const app = express();
app.post('/chat', async (req, res) => { const r = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.KEY }, body: JSON.stringify(req.body) }); res.json(await r.json()); });
`,
    exploit: { prompt: "Call the open endpoint 30 times without logging in and paste the quota-exceeded id.", expect: (e, s) => e.trim() === "QUOTA-" + s.slice(0, 6).toUpperCase() },
    fixMustMatch: /\/chat/,
    fixAlso: [/(requireAuth|authenticate|verifyToken)/, /rateLimit/i],
    hint: "Require a signed-in user and rate limit the route before it touches the paid provider."
  })
};
var ROOM_IDS = Object.keys(ROOMS);

// src/core/checks.ts
var import_secrets = __toESM(require_secrets(), 1);
var import_dataAccess = __toESM(require_dataAccess(), 1);
var import_uploads = __toESM(require_uploads(), 1);
var import_paidFeatures = __toESM(require_paidFeatures(), 1);
var import_aiEndpoints = __toESM(require_aiEndpoints(), 1);
var CHECKS = {
  "secrets-in-frontend-code": import_secrets.default.scanSecrets,
  "data-access-without-rules": import_dataAccess.default.scanDataAccess,
  "unlimited-uploads": import_uploads.default.scanUploads,
  "paid-features-unchecked-on-server": import_paidFeatures.default.scanPaidFeatures,
  "uncapped-ai-endpoint": import_aiEndpoints.default.scanAiEndpoints
};

// src/core/validate.ts
var MAX_LINE = 400;
function validateExploit(roomId, salt, evidence) {
  const room = buildRoom(roomId, salt);
  if (typeof evidence !== "string" || evidence.length === 0 || evidence.length > 200) return { ok: false, reason: "Evidence must be 1 to 200 characters." };
  return room.exploit.expect(evidence, salt) ? { ok: true, reason: "Exploit demonstrated." } : { ok: false, reason: "That evidence does not match what the vulnerable app exposes." };
}
function applyFix(files, file, line, replacement) {
  return files.map((f) => {
    if (f.relPath !== file) return f;
    const lines = f.content.split("\n");
    lines[line - 1] = replacement;
    return { relPath: f.relPath, content: lines.join("\n") };
  });
}
function validateFix(roomId, salt, replacement) {
  const room = buildRoom(roomId, salt);
  if (typeof replacement !== "string" || replacement.trim().length === 0) return { ok: false, reason: "Enter a replacement line." };
  if (/[\r\n]/.test(replacement)) return { ok: false, reason: "The remediation must be a single line." };
  if (replacement.length > MAX_LINE) return { ok: false, reason: "Keep the fix under " + MAX_LINE + " characters." };
  const patched = applyFix(room.files, room.file, room.line, replacement);
  const findings = CHECKS[room.check](patched);
  if (findings.length) return { ok: false, reason: "Warden still reports: " + findings[0].detail.slice(0, 160) };
  const text = patched.map((f) => f.content).join("\n");
  if (room.id === "ghost-vault" && /sk_live_/i.test(replacement)) return { ok: false, reason: "The secret is still in the file." };
  if (!room.fixMustMatch.test(replacement)) return { ok: false, reason: "The fix removed the feature instead of securing it." };
  for (const re of room.fixAlso) if (!re.test(replacement)) return { ok: false, reason: "The fix does not show a real safeguard yet. " + room.hint };
  void text;
  return { ok: true, reason: "Warden reports nothing and the safeguard is present." };
}

// src/core/scoring.ts
var ROUND_MS = 10 * 60 * 1e3;
function points(elapsedMs, rank, durationMs = ROUND_MS) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0 || elapsedMs > durationMs || rank < 1) return 0;
  const decay = Math.max(0.2, 1 - elapsedMs / durationMs);
  const share = rank === 1 ? 1 : Math.max(0.25, 0.7 / rank);
  return Math.round(1e3 * decay * share);
}

// supabase/functions/ss-api/src.ts
var URL = Deno.env.get("SUPABASE_URL");
var SVC = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
var db = createClient(URL, SVC, { auth: { persistSession: false } });
var CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
var json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "content-type": "application/json" } });
var rid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Sign in first" }, 401);
  let body;
  try {
    const t = await req.text();
    if (t.length > 4e3) return json({ error: "Too large" }, 413);
    body = JSON.parse(t);
  } catch {
    return json({ error: "Bad JSON" }, 400);
  }
  const name = String(body.name || "Agent").replace(/[^\w .-]/g, "").slice(0, 24) || "Agent";
  const since = new Date(Date.now() - 6e4).toISOString();
  const { count } = await db.from("ss_calls").select("*", { count: "exact", head: true }).eq("user_id", user.id).gte("at", since);
  if ((count ?? 0) >= 30) return json({ error: "Slow down" }, 429);
  await db.from("ss_calls").insert({ user_id: user.id });
  if (body.action === "create_round") {
    const room = String(body.room || "");
    if (!ROOM_IDS.includes(room)) return json({ error: "Unknown room" }, 400);
    const { data: open } = await db.from("ss_rounds").select("id").eq("room_key", room).is("winner", null).gt("ends_at", (/* @__PURE__ */ new Date()).toISOString()).limit(1);
    if (open && open.length) return json({ round_id: open[0].id });
    const salt2 = rid() + rid(), id = crypto.randomUUID();
    const ends = new Date(Date.now() + ROUND_MS).toISOString();
    const a = await db.from("ss_rounds").insert({ id, room_key: room, ends_at: ends, created_by: user.id });
    if (a.error) return json({ error: "Could not start" }, 500);
    await db.from("ss_secrets").insert({ round_id: id, salt: salt2 });
    return json({ round_id: id });
  }
  const { data: round } = await db.from("ss_rounds").select("id,room_key,started_at,ends_at,winner").eq("id", String(body.round_id || "")).maybeSingle();
  if (!round) return json({ error: "No such round" }, 404);
  const { data: sec } = await db.from("ss_secrets").select("salt").eq("round_id", round.id).maybeSingle();
  const salt = sec?.salt;
  if (body.action === "get_challenge") {
    const room = buildRoom(round.room_key, salt);
    return json({ id: room.id, title: room.title, vuln: room.vuln, files: room.files, file: room.file, line: room.line, prompt: room.exploit.prompt, hint: room.hint, ends_at: round.ends_at });
  }
  if (body.action === "submit") {
    if (Date.now() > new Date(round.ends_at).getTime()) return json({ ok: false, reason: "This round has ended." });
    const kind = body.kind === "fix" ? "fix" : "exploit";
    const text = String(body.payload ?? "");
    const v = kind === "exploit" ? validateExploit(round.room_key, salt, text) : validateFix(round.room_key, salt, text);
    const col = kind === "exploit" ? "exploit_ok" : "fix_ok";
    await db.from("ss_progress").upsert({ round_id: round.id, user_id: user.id, display_name: name }, { onConflict: "round_id,user_id", ignoreDuplicates: true });
    if (!v.ok) return json({ ok: false, reason: v.reason });
    await db.from("ss_progress").update({ [col]: true }).eq("round_id", round.id).eq("user_id", user.id);
    const { data: p } = await db.from("ss_progress").select("exploit_ok,fix_ok,completed_at").eq("round_id", round.id).eq("user_id", user.id).single();
    if (p?.exploit_ok && p?.fix_ok && !p.completed_at) {
      const { count: done } = await db.from("ss_progress").select("*", { count: "exact", head: true }).eq("round_id", round.id).not("completed_at", "is", null);
      const rank = (done ?? 0) + 1, elapsed = Date.now() - new Date(round.started_at).getTime(), pts = points(elapsed, rank);
      await db.from("ss_progress").update({ completed_at: (/* @__PURE__ */ new Date()).toISOString(), points: pts }).eq("round_id", round.id).eq("user_id", user.id);
      if (rank === 1) await db.from("ss_rounds").update({ winner: user.id, winner_name: name }).eq("id", round.id).is("winner", null);
      return json({ ok: true, reason: v.reason, complete: true, points: pts, rank });
    }
    return json({ ok: true, reason: v.reason, complete: false });
  }
  return json({ error: "Unknown action" }, 400);
});
