import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './test-fixture.js';
import { createHandler } from './worker.js';

test('app restores a signed wallet after restart, shares refresh and signs out', async t => {
  const f = fixture();
  t.after(() => f.sqlite.close());
  const handle = createHandler(async () => f.chain);
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      const source = `
        const entries = new Map();
        export const getItemAsync = async key => entries.get(key);
        export const setItemAsync = async (key, value) => entries.set(key, value);
        export const deleteItemAsync = async key => entries.delete(key);
      `;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) };
    },
  });
  t.after(() => hooks.deregister());
  let refreshes = 0;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/auth/refresh')) refreshes++;
    return handle(new Request(url, init), f.env);
  });
  const { kairoApi } = await import('../app/src/lib/api.ts');
  const wallet = f.participant.address;
  const { id, message } = await kairoApi.authChallenge(wallet);
  await kairoApi.authVerify(id, await f.participant.signMessage(message), wallet);
  assert.equal((await kairoApi.authMe()).wallet, wallet);
  const { kairoApi: reopened } = await import('../app/src/lib/api.ts?restart');
  const [me, other] = await Promise.all([reopened.authMe(), reopened.authMe()]);
  assert.equal(refreshes, 2);
  assert.equal(me.wallet, wallet);
  assert.equal(other.wallet, wallet);
  const organizer = await f.login(f.organizer);
  const qr = await (await f.request('/events/1/qr/session', {}, organizer)).json();
  const claim = await reopened.claimEvent(1, { permanentConsent: true, qr: qr.token });
  assert.equal((await reopened.getClaim(claim.ticket)).wallet, wallet);
  await reopened.authLogout();
  await assert.rejects(reopened.authMe(), { status: 401 });
});
