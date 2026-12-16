import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

test('cookie-only Worker restores while valid, survives a network error and stops on logout', async t => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      const store = `
        const keys = new Map();
        export const getItemAsync = async key => keys.get(key);
        export const setItemAsync = async (key, value) => keys.set(key, value);
        export const deleteItemAsync = async key => keys.delete(key);
      `;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(store) };
    },
  });
  t.after(() => hooks.deregister());
  const wallet = '0x' + 'ab'.repeat(20);
  const requests = [];
  let offline = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push([new URL(url).pathname, options.credentials, options.headers.Authorization]);
    if (offline) throw new TypeError('Network request failed');
    return Response.json({ wallet });
  });
  const { kairoApi } = await import('./lib/api.ts');
  await kairoApi.authVerify('challenge', 'signature', wallet);
  const { kairoApi: reopened } = await import('./lib/api.ts?reopen');
  offline = true;
  await assert.rejects(reopened.authMe(), { code: 'NETWORK_ERROR' });
  offline = false;
  assert.equal((await reopened.authMe()).wallet, wallet);
  await reopened.authLogout();
  await assert.rejects(reopened.authMe(), { status: 401 });
  assert.deepEqual(requests, ['verify','me','me','logout'].map(path => ['/api/auth/' + path, 'include', undefined]));
});
