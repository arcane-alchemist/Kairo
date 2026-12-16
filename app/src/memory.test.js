import { test } from 'node:test';
import assert from 'node:assert/strict';
import { badgeKey, readStars, starredItems, toggleStar, drawBadge, turnTarget } from './lib/memory.ts';
const a = { contractAddress: '0xAA', tokenId: 1 },
  b = { contractAddress: '0xbb', tokenId: 1 };
test('shuffle respects contract identity, avoids repeats across rounds', () => {
  let history = [];
  for (const expected of [a, b, a, b]) {
    const pick = drawBadge([a, b], history, () => (history.length === 2 ? 0.99 : 0));
    assert.equal(pick.item, expected);
    history = pick.history;
  }
});
test('empty, singleton and changed collections', () => {
  assert.equal(drawBadge([], []), null);
  assert.equal(drawBadge([a], ['0xaa:1']).item, a);
  assert.equal(drawBadge([b], ['0xaa:1']).item, b);
});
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
