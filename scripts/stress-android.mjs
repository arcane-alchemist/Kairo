// Run from repo root. In-process Worker + SQLite only. No provider, public endpoint or production keys.
import { Wallet, randomBytes, hexlify } from 'ethers';
import assert from 'node:assert/strict';
import { fixture } from '../serverless/test-fixture.js';
import { createHandler } from '../serverless/worker.js';
import { mintNext } from '../serverless/mint.js';

const count = 240;
const wallets = Array.from({ length: count }, () => new Wallet(hexlify(randomBytes(32))));
async function run(shared, mixed = false, sharedClaimOnly = false) {
  const f = fixture();
  const { chain, sqlite, DB, env } = f;
  sqlite.exec('UPDATE events SET cap=240 WHERE id=1');
  const minted = new Map(),
    batches = new Map(),
    calls = { event: 0, compatibility: 0, token: 0 };
  Object.assign(chain, {
    event: async () => {
      calls.event++;
      return {
        cap: 240n,
        minted: BigInt(minted.size),
        startsAt: BigInt(f.seconds - 60),
        endsAt: BigInt(f.seconds + 3600),
        paused: false,
      };
    },
    batchCompatible: async () => {
      calls.compatibility++;
      return true;
    },
    token: async (_, wallet) => {
      calls.token++;
      return minted.get(wallet) || '0';
    },
    signMintBatch: async (items) => {
      const hash = '0x' + (batches.size + 1).toString(16).padStart(64, '0');
      batches.set(hash, items);
      return { raw: hash, hash };
    },
    broadcast: async (raw) => {
      for (const { wallet } of batches.get(raw))
        if (!minted.has(wallet)) minted.set(wallet, String(minted.size + 1));
    },
    receipt: async (hash) => (minted.has(batches.get(hash)[0].wallet) ? { status: 1 } : null),
  });
  const routes = [{ publicLink: true }];
  if (mixed) {
    const organizer = await f.login(f.organizer);
    const qr = await (
      await f.request('/events/1/qr/session', { rotationSeconds: 30, durationSeconds: 600 }, organizer)
    ).json();
    const nfc = await (await f.request('/events/1/nfc/session', { durationSeconds: 600 }, organizer)).json();
    assert(qr.token && nfc.challenge);
    routes.push({ qr: qr.token }, { nfcChallenge: nfc.challenge });
  }
  const worker = createHandler(async () => chain);
  const failures = {},
    times = { login: [], claim: [] };
  const start = performance.now();
  const results = await Promise.all(
    wallets.map(async (account, i) => {
      let token;
      async function call(path, body) {
        const origin = 'https://kairo.test';
        const res = await worker(
          new Request(origin + '/api/' + path, {
            method: body ? 'POST' : 'GET',
            headers: {
              Origin: origin,
              'Content-Type': 'application/json',
              'CF-Connecting-IP':
                shared || (sharedClaimOnly && path === 'events/1/claim') ? '192.0.2.1' : '192.0.2.' + (i + 1),
              ...(token ? { Authorization: 'Bearer ' + token } : {}),
            },
            body: JSON.stringify(body),
          }),
          env,
        );
        if (!res.ok) {
          const key = path + ' ' + res.status;
          failures[key] = (failures[key] || 0) + 1;
          throw new Error(key);
        }
        return res.json();
      }
      try {
        const before = performance.now();
        const { id, message } = await call('auth/challenge', { wallet: account.address, mobile: true });
        const { refreshToken } = await call('auth/verify', {
          id,
          signature: await account.signMessage(message),
        });
        token = (await call('auth/refresh', { refreshToken })).accessToken;
        assert.equal((await call('auth/me')).wallet, account.address);
        times.login.push(performance.now() - before);
        const begin = performance.now();
        const { ticket } = await call('events/1/claim', {
          ...routes[i % routes.length],
          permanentConsent: true,
        });
        times.claim.push(performance.now() - begin);
        return ticket;
      } catch (e) {
        if (!failures[e.message]) throw e;
      }
    }),
  );
  const tickets = results.filter(Boolean);
  const burstMs = Math.round(performance.now() - start);
  const before = { ...calls };
  let passes = 0;
  while (await mintNext(DB, chain)) assert(++passes <= count);
  const confirmed = sqlite.prepare("SELECT count(*) AS n FROM jobs WHERE status='confirmed'").get().n;
  function stats(values) {
    values.sort((a, b) => a - b);
    return [50, 95, 99].map((q) => Math.round(values[Math.ceil((values.length * q) / 100) - 1]));
  }
  console.log(
    JSON.stringify({
      shared,
      sharedClaimOnly,
      mixed,
      count,
      authenticated: times.login.length,
      accepted: tickets.length,
      confirmed,
      failures,
      burstMs,
      loginMs_p50_p95_p99: stats(times.login),
      claimMs_p50_p95_p99: stats(times.claim),
      passes,
      batches: batches.size,
      queueReads: Object.fromEntries(Object.keys(calls).map((k) => [k, calls[k] - before[k]])),
    }),
  );
  assert.equal(new Set(tickets).size, tickets.length);
  assert.equal(confirmed, tickets.length);
  assert.equal(minted.size, confirmed);
  assert.equal(confirmed, shared || sharedClaimOnly ? 20 : count);
  assert.equal(times.login.length, shared ? 20 : count);
  assert.equal(batches.size, Math.ceil(confirmed / 20));
  assert.equal(calls.event - before.event, batches.size);
  assert.equal(calls.compatibility - before.compatibility, batches.size);
  sqlite.close();
}
// Keep every burst in one rate-limit minute so the test cannot straddle a bucket boundary.
const clock = Date.now;
const instant = clock();
try {
  Date.now = () => instant;
  await run(false);
  await run(true);
  await run(false, true);
  await run(false, true, true);
} finally {
  Date.now = clock;
}
