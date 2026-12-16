import { publicWallet, readCollection } from './lib/collection.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { collectionMilestones } from './lib/student-model.ts';

test('milestones require distinct verified contract and token pairs', () => {
  const badge = { tokenId: '20', contractAddress: '0xAB', ownershipVerified: true };
  assert.deepEqual(collectionMilestones([{ ...badge, ownershipVerified: false }]), {
    count: 0,
    unlocked: [],
  });
  assert.deepEqual(
    collectionMilestones([
      badge,
      { ...badge, contractAddress: '0xab' },
      { ...badge, contractAddress: '0xcd' },
    ]),
    { count: 2, unlocked: [1] },
  );
  assert.deepEqual(
    collectionMilestones(Array.from({ length: 5 }, (_, tokenId) => ({ ...badge, tokenId }))).unlocked,
    [1, 5],
  );
});

test('watch lookup validates checksums and rejects malformed or zero addresses', () => {
  const address = '0x6d986ddd03bf698438ffaf30841458fd694412a0';
  assert.equal(publicWallet(' ' + address + ' ').toLowerCase(), address);
  for (const invalid of [
    address.slice(2),
    address + '1',
    address.replace('ddd', 'Ddd'),
    '0x' + '0'.repeat(40),
  ])
    assert.equal(publicWallet(invalid), '');
});

test('collection pages merge by contract and token, stale wallet requests stop', async () => {
  const first = { tokenId: '1', contractAddress: '0xAB' };
  const second = { ...first, contractAddress: '0xCD' };
  const load = async (cursor) => ({
    items: cursor === 1 ? [first] : [first, second],
    nextCursor: cursor === 1 ? 11 : null,
    total: 2,
  });
  assert.deepEqual((await readCollection(load, () => true)).items, [first, second]);
  assert.equal(await readCollection(load, () => false), undefined);
  await assert.rejects(
    readCollection(
      async () => ({ items: [], total: 1, nextCursor: 1 }),
      () => true,
    ),
    /advance/,
  );
});
