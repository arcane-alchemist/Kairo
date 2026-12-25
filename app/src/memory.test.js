import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeKey, readStars, starredItems, toggleStar, turnTarget } from './lib/memory.ts';
const a = { contractAddress: '0xAA', tokenId: 1 },
  b = { contractAddress: '0xbb', tokenId: 1 };
test('short drags snap back and deliberate swipes turn one side', () => {
  assert.equal(turnTarget(1, -10, 0), 1);
  assert.equal(turnTarget(1, -90, 0), 0);
  assert.equal(turnTarget(0, 200, 2), 1);
});

test('stars retain most recent order across reloads and ignore missing tokens', () => {
  const first = toggleStar([], badgeKey(a));
  const both = readStars(JSON.stringify(toggleStar(first, badgeKey(b))));
  assert.deepEqual(starredItems([a, b], both), [b, a]);
  assert.deepEqual(starredItems([a], both), [a]);
  assert.deepEqual(toggleStar(both, badgeKey(b)), first);
  assert.deepEqual(readStars(null), []);
  assert.throws(() => readStars('[1]'));
});
