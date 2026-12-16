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
