import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyDiscordSignature } from '../src/bot/verify.ts';
import { route } from '../src/bot/commands.ts';

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pubHex = (publicKey.export({ format: 'der', type: 'spki' }) as Buffer).subarray(12).toString('hex');
const sign = (ts: string, body: string) => crypto.sign(null, Buffer.from(ts + body), privateKey).toString('hex');

test('valid signature accepted', () => assert.equal(verifyDiscordSignature({ rawBody: '{"a":1}', timestamp: '1700000000', signature: sign('1700000000', '{"a":1}'), publicKeyHex: pubHex }), true));
test('tampered body, wrong timestamp, missing parts rejected', () => {
  const sig = sign('1700000000', '{"a":1}');
  assert.equal(verifyDiscordSignature({ rawBody: '{"a":2}', timestamp: '1700000000', signature: sig, publicKeyHex: pubHex }), false);
  assert.equal(verifyDiscordSignature({ rawBody: '{"a":1}', timestamp: '1700000001', signature: sig, publicKeyHex: pubHex }), false);
  assert.equal(verifyDiscordSignature({ rawBody: '{"a":1}', timestamp: '1700000000', signature: sig }), false);
  assert.equal(verifyDiscordSignature({ rawBody: '{"a":1}', timestamp: '1700000000', signature: 'zz', publicKeyHex: pubHex }), false);
});
test('routing: ping, start, results, unknown room and junk', () => {
  assert.deepEqual(route({ type: 1 }), { kind: 'ping' });
  assert.deepEqual(route({ type: 2, data: { name: 'swarm', options: [{ name: 'start', options: [{ name: 'room', value: 'ghost-vault' }] }] } }), { kind: 'start', room: 'ghost-vault' });
  assert.deepEqual(route({ type: 2, data: { name: 'swarm', options: [{ name: 'results' }] } }), { kind: 'results' });
  assert.equal(route({ type: 2, data: { name: 'swarm', options: [{ name: 'start', options: [{ name: 'room', value: '../x' }] }] } }), null);
  assert.equal(route(null), null); assert.equal(route({ type: 2, data: { name: 'other' } }), null);
});
