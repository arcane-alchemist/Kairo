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

test('event link review accepts Kairo event links and rejects unrelated destinations', () => {
  const site = 'https://kairo.test';
  for (const link of [site + '/#drop/12', site + '/drop/12', 'kairo://drop/12']) {
    assert.deepEqual(parseScan(link, site), { kind: 'event', eventId: 12 });
  }
  for (const link of [site + '/#drop/0', site + '/#drop/4?qr=bad', 'https://example.org/#drop/12']) {
    assert.equal(parseScan(link, site), null);
  }
});

test('third-party QR generators can encode website, application and signed links', async () => {
  const { scanDestination } = await import('./lib/scan.ts');
  const site = 'https://kairo.test';
  const qr = await rotatingQRToken('a'.repeat(32), 4, crypto.randomUUID(), 15, 'b'.repeat(32));
  for (const path of ['/?qr=' + qr + '#drop/4', '/?drop=4&qr=' + qr, '/#/drop/4/?qr=' + qr]) {
    assert.deepEqual(scanDestination(site + path, site), { kind: 'qr', eventId: 4, qrToken: qr });
  }
  assert.equal(scanDestination(site + '/?qr=' + qr + '#drop/9', site).kind, 'invalid');
  assert.equal(scanDestination('kairo://event/4', site).eventId, 4);
  assert.equal(scanDestination('https://short.example/abc#drop/4', site).kind, 'link');
  assert.equal(scanDestination('www.example.org', site).url, 'https://www.example.org/');
  assert.equal(scanDestination('mailto:test@example.org', site).kind, 'link');
  for (const text of ['hello', 'javascript:alert(1)', 'intent://send', 'file:///tmp', 'https://a:b@host.com'])
    assert.equal(scanDestination(text, site).kind, 'text');
});
