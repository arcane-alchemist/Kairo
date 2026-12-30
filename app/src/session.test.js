import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

test('cookie-only Worker restores while valid, survives a network error and stops on logout', async (t) => {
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
  assert.deepEqual(
    requests,
    ['verify', 'me', 'me', 'me', 'me', 'logout'].map((path) => ['/api/auth/' + path, 'include', undefined]),
  );
});

test('DNS errors recover on sign-in, never replay a mint, and do not leak native exceptions', async (t) => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      return {
        shortCircuit: true,
        url: 'data:text/javascript,' + encodeURIComponent("export const getItemAsync=async()=> 'http-only'"),
      };
    },
  });
  t.after(() => hooks.deregister());
  const { apiRequest } = await import('./lib/api.ts?dns');
  let attempts = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    attempts++;
    if (attempts !== 2) throw new TypeError('java.net.UnknownHostException: Unable to resolve host');
    return Response.json({ id: 'ok' });
  });
  assert.equal((await apiRequest('/auth/challenge', { body: {} })).id, 'ok');
  assert.equal(attempts, 2);
  await assert.rejects(
    apiRequest('/events/1/claim', { body: {} }),
    (e) => e.code === 'DNS_ERROR' && !e.message.includes('java.net'),
  );
  assert.equal(attempts, 3);
});

test('after signing, retry a temporary gateway failure without replaying verification or accepting another wallet', async (t) => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      const store = `
        let token;
        export const getItemAsync = async () => token;
        export const setItemAsync = async (_, value) => { token = value; };
        export const deleteItemAsync = async () => { token = undefined; };
      `;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(store) };
    },
  });
  t.after(() => hooks.deregister());
  const { kairoApi, loadVerifiedSession } = await import('./lib/api.ts?verified');
  const wallet = '0x' + 'ab'.repeat(20);
  const calls = [];
  const responses = [
    Response.json({ wallet, refreshToken: 'refresh' }),
    Response.json({ wallet, accessToken: 'access' }),
    Response.json({}, { status: 503 }),
    Response.json({ wallet }),
    Response.json({ wallet: '0x' + 'cd'.repeat(20) }),
    Response.json({}),
  ];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname.split('/').pop();
    calls.push(path);
    if (path === 'me') assert.equal(options.headers.Authorization, 'Bearer access');
    return responses.shift();
  });
  await kairoApi.authVerify('challenge', 'signature', wallet);
  assert.equal((await loadVerifiedSession(wallet, kairoApi.authMe)).wallet, wallet);
  await assert.rejects(loadVerifiedSession(wallet, kairoApi.authMe), /does not match/);
  await assert.rejects(kairoApi.authMe(), { status: 401 });
  assert.deepEqual(calls, ['verify', 'refresh', 'me', 'me', 'me', 'revoke']);
});

test('mobile participant login and restart skip admin RPC, renew safely, and cannot restore after logout', async t => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      const source = `
        let credential = null;
        export const getItemAsync = async () => credential;
        export const setItemAsync = async (_, value) => { credential = value; };
        export const deleteItemAsync = async () => { credential = null; };
      `;
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) };
    },
  });
  t.after(() => hooks.deregister());
  const wallet = '0x' + 'ab'.repeat(20);
  const calls = [];
  let expired = false;
  let failure = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const route = new URL(url).pathname.split('/').pop();
    calls.push(route);
    if (route === 'verify') return Response.json({ wallet, refreshToken: 'device' });
    if (route === 'refresh') {
      assert.equal(JSON.parse(options.body).refreshToken, 'device');
      if (failure) return Response.json({}, { status: failure });
      return Response.json({ wallet, accessToken: 'access' });
    }
    if (route === 'me') {
      if (expired) { expired = false; return Response.json({}, { status: 401 }); }
      return Response.json({ wallet });
    }
    assert.equal(route, 'revoke');
    return Response.json({});
  });
  const login = await import('./lib/api.ts?mobile-login');
  await login.kairoApi.authVerify('challenge', 'signed', wallet);
  assert.equal((await login.loadVerifiedSession(wallet)).wallet, wallet);
  assert.deepEqual(calls, ['verify', 'refresh']);
  const restored = await import('./lib/api.ts?mobile-restart');
  failure = 503;
  await assert.rejects(restored.participantSession(), { status: 503 });
  failure = 0;
  const sessions = await Promise.all([restored.participantSession(), restored.participantSession()]);
  assert.ok(sessions.every(s => s.wallet === wallet && !s.admin));
  assert.deepEqual(calls.slice(2), ['refresh', 'refresh']);
  expired = true;
  await restored.kairoApi.authMe();
  assert.deepEqual(calls.slice(-3), ['me', 'refresh', 'me']);
  failure = 401;
  const revoked = await import('./lib/api.ts?mobile-expired');
  await assert.rejects(revoked.participantSession(), { status: 401 });
  await restored.kairoApi.authLogout();
  const reopened = await import('./lib/api.ts?mobile-out');
  await assert.rejects(reopened.participantSession(), { status: 401 });
  assert.equal(calls.at(-1), 'revoke');
});

test('a failed unsigned mobile challenge gets one fresh request without replaying signatures or rate limits', async t => {
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name !== 'expo-secure-store') return next(name, context);
      return { shortCircuit: true, url: 'data:text/javascript,export default {}' };
    },
  });
  t.after(() => hooks.deregister());
  const { kairoApi } = await import('./lib/api.ts?mobile-challenge');
  let calls = 0;
  const wallet = '0x' + 'ab'.repeat(20);
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    calls++;
    if (calls === 4) {
      assert.equal(new URL(url).pathname, '/api/auth/mobile-challenge');
      assert.deepEqual(JSON.parse(opts.body), {});
      return Response.json({ id: 'preflight', message: 'native' });
    }
    assert.equal(new URL(url).pathname, '/api/auth/challenge');
    assert.deepEqual(JSON.parse(opts.body), { wallet, mobile: true });
    if (calls === 1) throw new DOMException('timeout', 'AbortError');
    if (calls === 2) return Response.json({ id: 'new', message: 'new' });
    return Response.json({}, { status: 429 });
  });
  assert.equal((await kairoApi.authChallenge(wallet)).id, 'new');
  await assert.rejects(kairoApi.authChallenge(wallet), { status: 429 });
  assert.equal(calls, 3);
  assert.equal((await kairoApi.authChallenge()).id, 'preflight');
});
