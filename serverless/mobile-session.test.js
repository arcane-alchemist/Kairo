import test from 'node:test';
import assert from 'node:assert/strict';
import { fixture } from './test-fixture.js';
import { createHandler } from './worker.js';

test('mobile sign-in survives access expiry and logout revokes both credentials', async t => {
  const f = fixture();
  t.after(() => f.sqlite.close());
  const handle = createHandler(async () => f.chain);
  const me = token => handle(new Request('https://kairo.test/api/auth/me', {
    headers: { Authorization: 'Bearer ' + token },
  }), f.env);
  const wallet = f.participant.address;
  const challenge = await (await f.request('/auth/challenge', { wallet, mobile: true })).json();
  assert.match(challenge.message, /until you sign out/);
  const signature = await f.participant.signMessage(challenge.message);
  const verified = await f.request('/auth/verify', { id: challenge.id, signature });
  assert.equal(verified.headers.get('set-cookie'), null);
  const { refreshToken } = await verified.json();
  const refresh = () => f.request('/auth/refresh', { refreshToken });
  assert.equal((await me(refreshToken)).status, 401);
  const first = await (await refresh()).json();
  assert.equal((await (await me(first.accessToken)).json()).wallet, wallet);
  f.sqlite.exec('UPDATE mobile_sessions SET access_expires_at=0');
  assert.equal((await me(first.accessToken)).status, 401);
  const next = await (await refresh()).json();
  assert.equal((await me(next.accessToken)).status, 200);
  assert.equal((await f.request('/auth/revoke', { refreshToken })).status, 200);
  assert.equal((await me(next.accessToken)).status, 401);
  assert.equal((await refresh()).status, 401);
});

test('mobile idle and absolute expiry fail closed, while web logins still get cookies', async t => {
  const f = fixture();
  t.after(() => f.sqlite.close());
  const wallet = f.participant.address;
  async function login(mobile) {
    const challenge = await (await f.request('/auth/challenge', { wallet, mobile })).json();
    const signature = await f.participant.signMessage(challenge.message);
    return f.request('/auth/verify', { id: challenge.id, signature });
  }
  const web = await login(false);
  assert.match(web.headers.get('set-cookie'), /kairo_session=/);
  assert.equal((await web.json()).refreshToken, undefined);
  const { refreshToken } = await (await login(true)).json();
  const refresh = () => f.request('/auth/refresh', { refreshToken });
  f.sqlite.exec('UPDATE mobile_sessions SET refresh_expires_at=1');
  assert.equal((await refresh()).status, 401);
  f.sqlite.exec('UPDATE mobile_sessions SET refresh_expires_at=4102444800,absolute_expires_at=1');
  assert.equal((await refresh()).status, 401);
});

test('native preflight authenticates only the signer and rejects replay and expiration', async t => {
  const f = fixture();
  t.after(() => f.sqlite.close());
  const challenge = async () => (await f.request('/auth/mobile-challenge', {})).json();
  const { id, message } = await challenge();
  assert.match(message, /^Kairo mobile sign-in\nDomain: kairo.test\n/);
  assert.ok(message.includes(id.replaceAll('-', '')));
  const verify = (id, signature) => f.request('/auth/verify', { id, signature });
  assert.equal((await verify(id, 'bad')).status, 401);
  const signature = await f.participant.signMessage(message);
  const verified = await verify(id, signature);
  assert.equal(verified.headers.has('set-cookie'), false);
  const { wallet, refreshToken } = await verified.json();
  assert.equal(wallet, f.participant.address);
  assert.equal((await verify(id, signature)).status, 401);
  assert.equal((await (await f.request('/auth/refresh', { refreshToken })).json()).wallet, wallet);
  const expired = await challenge();
  f.sqlite.exec('UPDATE challenges SET expires_at=0');
  assert.equal((await verify(expired.id, await f.participant.signMessage(expired.message))).status, 401);
});
