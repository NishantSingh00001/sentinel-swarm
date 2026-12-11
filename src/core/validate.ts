import { CHECKS, type File } from './checks.ts';
import { buildRoom } from './rooms.ts';

export type Verdict = { ok: boolean; reason: string };
const MAX_LINE = 400;

export function validateExploit(roomId: string, salt: string, evidence: string): Verdict {
  const room = buildRoom(roomId, salt);
  if (typeof evidence !== 'string' || evidence.length === 0 || evidence.length > 200) return { ok: false, reason: 'Evidence must be 1 to 200 characters.' };
  return room.exploit.expect(evidence, salt) ? { ok: true, reason: 'Exploit demonstrated.' } : { ok: false, reason: 'That evidence does not match what the vulnerable app exposes.' };
}

/** Replace the single vulnerable line with the player's one-line fix and re-run Warden's check on the result. */
export function applyFix(files: File[], file: string, line: number, replacement: string): File[] {
  return files.map((f) => {
    if (f.relPath !== file) return f;
    const lines = f.content.split('\n'); lines[line - 1] = replacement; return { relPath: f.relPath, content: lines.join('\n') };
  });
}

export function validateFix(roomId: string, salt: string, replacement: string): Verdict {
  const room = buildRoom(roomId, salt);
  if (typeof replacement !== 'string' || replacement.trim().length === 0) return { ok: false, reason: 'Enter a replacement line.' };
  if (/[\r\n]/.test(replacement)) return { ok: false, reason: 'The remediation must be a single line.' };
  if (replacement.length > MAX_LINE) return { ok: false, reason: 'Keep the fix under ' + MAX_LINE + ' characters.' };
  const patched = applyFix(room.files, room.file, room.line, replacement);
  const findings = CHECKS[room.check](patched);
  if (findings.length) return { ok: false, reason: 'Warden still reports: ' + findings[0].detail.slice(0, 160) };
  const text = patched.map((f) => f.content).join('\n');
  if (room.id === 'ghost-vault' && /sk_live_/i.test(replacement)) return { ok: false, reason: 'The secret is still in the file.' };
  if (!room.fixMustMatch.test(replacement)) return { ok: false, reason: 'The fix removed the feature instead of securing it.' };
  for (const re of room.fixAlso) if (!re.test(replacement)) return { ok: false, reason: 'The fix does not show a real safeguard yet. ' + room.hint };
  void text;
  return { ok: true, reason: 'Warden reports nothing and the safeguard is present.' };
}

export const vulnerableFindings = (roomId: string, salt: string) => { const r = buildRoom(roomId, salt); return CHECKS[r.check](r.files); };
