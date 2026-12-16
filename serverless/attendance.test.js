import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './test-fixture.js';

test('rotating QR session issues verifiable tokens, enforces active session, and stops cleanly', async () => {
  const { organizer, participant, request, login } = fixture();
  const orgCookie = await login(organizer);
  const userCookie = await login(participant);

  // Start rotating QR session with 15s rotation
  const start = await request('/events/1/qr/session', { rotationSeconds: 15, durationSeconds: 600 }, orgCookie);
  assert.equal(start.status, 201);
  const started = await start.json();
  assert.equal(started.active, true);
  assert.equal(started.rotationSeconds, 15);
  assert.ok(started.token.startsWith('qr.1.'));

  // Attendee claims using rotating QR token
  const claim = await request('/events/1/claim', { permanentConsent: true, qr: started.token }, userCookie);
  assert.equal(claim.status, 202);
  const claimed = await claim.json();
  assert.equal(claimed.status, 'pending');

  // Duplicate claim by same wallet is rejected
  const dup = await request('/events/1/claim', { permanentConsent: true, qr: started.token }, userCookie);
  assert.equal(dup.status, 409);

  // Stop QR session and verify token is rejected for another user
  const stop = await request('/events/1/qr/session/stop', {}, orgCookie);
  assert.equal(stop.status, 200);
  assert.equal((await stop.json()).active, false);

  const otherCookie = await login((await import('ethers')).Wallet.createRandom());
  const afterStop = await request('/events/1/claim', { permanentConsent: true, qr: started.token }, otherCookie);
  assert.equal(afterStop.status, 403);
});

test('NFC attendance session issues signed challenges, supports rotation, and rejects tampered/stopped challenges', async () => {
  const { organizer, participant, outsider, request, login } = fixture();
  const orgCookie = await login(organizer);
  const userCookie = await login(participant);
  const outsiderCookie = await login(outsider);

  // Start NFC session
  const start = await request('/events/1/nfc/session', { durationSeconds: 600 }, orgCookie);
  assert.equal(start.status, 201);
  const started = await start.json();
  assert.equal(started.active, true);
  assert.ok(started.challenge.startsWith('nfc.1.'));
  assert.ok(started.ndefUri.startsWith('kairo://nfc?c='));

  // Tampered challenge is rejected
  const tampered = started.challenge.slice(0, -4) + 'dead';
  const bad = await request('/events/1/claim', { permanentConsent: true, nfcChallenge: tampered }, userCookie);
  assert.equal(bad.status, 403);

  // Valid NFC challenge succeeds
  const claim = await request('/events/1/claim', { permanentConsent: true, nfcChallenge: started.challenge }, userCookie);
  assert.equal(claim.status, 202);

  // Rotate challenge and stop session
  const rot = await request('/events/1/nfc/challenge', {}, orgCookie);
  assert.equal(rot.status, 200);
  const rotated = await rot.json();
  assert.notEqual(rotated.challenge, started.challenge);

  const stale = await request('/events/1/claim', { permanentConsent: true, nfcChallenge: started.challenge }, outsiderCookie);
  assert.equal(stale.status, 403);

  await request('/events/1/nfc/session/stop', {}, orgCookie);
  const afterStop = await request('/events/1/claim', { permanentConsent: true, nfcChallenge: rotated.challenge }, outsiderCookie);
  assert.equal(afterStop.status, 403);
});
