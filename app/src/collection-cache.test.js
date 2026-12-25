import test from 'node:test';
import assert from 'node:assert/strict';
import { createCollectionCache } from './lib/collection.ts';

const alice = { wallet: '0xA', chainId: 11155111, contract: '0xC', api: 'https://kairo.test' };
const bob = { ...alice, wallet: '0xB' };
const badge = {
  id: 1, tokenId: '30', contractAddress: '0xc', title: 'Meetup', image: 'art.png',
  role: 'Attendee', club: 'Campus', ownershipVerified: true, history: [{ hash: 'tx', created_at: 10 }],
};
const full = { chainId: alice.chainId, total: 1, pending: 0, nextCursor: null, items: [badge] };
const empty = { ...full, total: 0, items: [] };
const update = { ...full, items: [{ ...badge, title: 'Updated' }] };

function fixture() {
  let time = 1;
  const disk = new Map();
  const storage = {
    read: async (key) => disk.get(key),
    write: async (key, value) => disk.set(key, value),
  };
  const restart = () => createCollectionCache(storage, () => time);
  return { disk, storage, restart, cache: restart(), advance: (ms) => { time += ms; } };
}

test('a warm visit and a restart reuse all badge details with zero new page calls', async () => {
  const { cache, restart } = fixture();
  let reads = 0;
  const load = async () => { reads++; return full; };
  const shown = [];
  for (const client of [cache, cache, restart()]) {
    await client.load({ ...alice, wallet: reads ? '0xa' : '0xA' }, load, (data) => shown.push(data));
  }
  assert.equal(reads, 1);
  assert.deepEqual(shown, [full, full, full]);
});

test('other wallets, chains, contracts and APIs cannot read the saved collection', async () => {
  const { cache, restart } = fixture();
  await cache.load(alice, async () => full, () => {});
  for (const scope of [bob, { ...alice, chainId: 1 }, { ...alice, contract: '0xd' }, { ...alice, api: 'other' }]) {
    const shown = [];
    await assert.rejects(restart().load(scope, async () => { throw Error('offline'); }, (data) => shown.push(data)));
    assert.deepEqual(shown, []);
  }
});

test('a stale or forced refresh shows saved data first and survives interrupted pagination', async () => {
  const { cache, restart, advance } = fixture();
  await cache.load(alice, async () => full, () => {});
  const shown = [];
  const display = (data) => shown.push(data);
  advance(300001);
  await assert.rejects(cache.load(alice, async (cursor) => {
    if (cursor === 1) return { ...update, nextCursor: 11, total: 2 };
    throw Error('offline');
  }, display), /offline/);
  assert.deepEqual(shown, [full]);
  await restart().load(alice, async () => update, display);
  assert.deepEqual(shown, [full, full, update]);
  await cache.load(bob, async () => empty, display);
  await cache.load(bob, async () => full, display, true);
  assert.deepEqual(shown.slice(-2), [empty, full]);
});

test('a mint invalidates an in-flight response and refetches only that wallet', async () => {
  const { cache } = fixture();
  const shown = [];
  const pending = Promise.withResolvers();
  const started = Promise.withResolvers();
  await cache.load(bob, async () => empty, () => {});
  const first = cache.load(alice, () => { started.resolve(); return pending.promise; }, (data) => shown.push(data));
  await started.promise;
  cache.invalidate('0xa');
  await cache.load(alice, async () => update, (data) => shown.push(data));
  pending.resolve(full);
  await first;
  await cache.load(bob, async () => assert.fail('unrelated wallet refreshed'), (data) => shown.push(data));
  assert.deepEqual(shown, [update, empty]);
});

test('corrupt files, failed writes and concurrent refreshes are safe', async () => {
  const { disk, storage, cache, restart } = fixture();
  await cache.load(alice, async () => full, () => {});
  disk.set([...disk.keys()][0], '{');
  storage.write = async () => { throw Error('full'); };
  const cold = restart();
  let reads = 0;
  const shown = [];
  const task = () => cold.load(alice, async () => { reads++; return update; }, (data) => shown.push(data));
  await Promise.all([task(), task()]);
  assert.equal(reads, 1);
  assert.deepEqual(shown, [update, update]);
});

test('fresh mint invalidation and manual refresh bypass the TTL on a complete collection', async () => {
  const { cache } = fixture();
  const shown = [];
  const display = (data) => shown.push(data);
  await cache.load(alice, async () => full, display);
  cache.invalidate(alice.wallet);
  await cache.load(alice, async () => update, display);
  await cache.load(alice, async () => empty, display, true);
  assert.deepEqual(shown, [full, full, update, update, empty]);
});

test('pending collections recheck quickly and expired snapshots are never displayed', async () => {
  const { cache, advance, restart } = fixture();
  const shown = [];
  const pending = { ...full, pending: 1 };
  await cache.load(alice, async () => pending, () => {});
  advance(15001);
  await cache.load(alice, async () => update, (data) => shown.push(data));
  advance(8 * 86400000);
  await restart().load(alice, async () => full, (data) => shown.push(data));
  assert.deepEqual(shown, [pending, update, full]);
});

test('all pages persist, including the same token ID issued by different contracts', async () => {
  const { cache, restart } = fixture();
  const archived = { ...badge, contractAddress: '0xd', title: 'Earlier event' };
  const fetchPage = async (cursor) => cursor === 1
    ? { ...full, total: 2, nextCursor: 11 }
    : { ...full, total: 2, items: [archived] };
  await cache.load(alice, fetchPage, () => {});
  const results = [];
  await restart().load(alice, async () => assert.fail('unexpected chain read'), (data) => results.push(data));
  assert.deepEqual(results, [{ ...full, total: 2, items: [badge, archived] }]);
});
