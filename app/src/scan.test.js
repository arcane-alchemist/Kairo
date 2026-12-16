import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceId, parseScan } from './lib/scan.ts';
import { rotatingQRToken, signNfcChallenge } from '../../serverless/claims.js';

test('scanner accepts Worker challenges and binds links to their event and origin', async () => {
  const site = 'https://kairo.test';
  const secret = 'a'.repeat(32);
  const id = crypto.randomUUID();
  const nonce = 'b'.repeat(32);
  const qr = await rotatingQRToken(secret, 4, id, 15, nonce);
  const nfc = await signNfcChallenge(secret, 4, id, 123456, nonce);
  assert.equal(attendanceId(nfc, 'nfc'), 4);
  assert.equal(attendanceId(qr, 'nfc'), null);
  for (const input of [qr, site + '/#drop/4?qr=' + qr, 'kairo://drop/4?qr=' + qr]) {
    assert.deepEqual(parseScan(input, site), { kind: 'qr', eventId: 4, qrToken: qr });
  }
  assert.equal(parseScan(site + '/#drop/5?qr=' + qr, site), null);
  assert.equal(parseScan('https://example.com/#drop/4', site), null);
  assert.equal(parseScan(site + '/?drop=4', site).kind, 'event');
  assert.equal(parseScan(site + '/#redeem/' + nonce, site).kind, 'redeem');
});
