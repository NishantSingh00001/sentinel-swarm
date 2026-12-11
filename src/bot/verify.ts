import crypto from 'node:crypto';
// Same Ed25519 pattern as Warden Connect: Discord gives a bare 32-byte key, Node needs SPKI, so prefix it.
const SPKI = Buffer.from('302a300506032b6570032100', 'hex');
export function verifyDiscordSignature(a: { rawBody: string; signature?: string; timestamp?: string; publicKeyHex?: string }): boolean {
  if (!a.signature || !a.timestamp || !a.publicKeyHex) return false;
  try {
    const key = crypto.createPublicKey({ key: Buffer.concat([SPKI, Buffer.from(a.publicKeyHex, 'hex')]), format: 'der', type: 'spki' });
    return crypto.verify(null, Buffer.concat([Buffer.from(a.timestamp), Buffer.from(a.rawBody)]), key, Buffer.from(a.signature, 'hex'));
  } catch { return false; }
}
