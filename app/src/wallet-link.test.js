import assert from 'node:assert/strict';
import test from 'node:test';
import { metaMaskLink, resetPairing, signWithRecovery } from './lib/wallet-link.ts';

test('only MetaMask connection links open and protocol data is preserved', () => {
  const link = 'metamask://connect/mwp?p=aaa%2Fbb%3D&c=1';
  assert.equal(metaMaskLink('https://metamask.app.link/connect/mwp?p=aaa%2Fbb%3D&c=1'), link);
  assert.equal(metaMaskLink(link), link);
  assert.equal(metaMaskLink('metamask://connect/mwp?id=session'), 'metamask://connect/mwp?id=session');
  for (const uri of [
    'metamask://connect/mwp',
    'metamask://connect/mwp?p=abc&id=other',
    'metamask://connect/mwp?p=',
    'https://example.org/connect',
    'metamask://send',
    'https://metamask.app.link.evil/connect',
  ])
    assert.throws(() => metaMaskLink(uri));
});

test('a fresh pairing removes only SDK state, including stale links and cached accounts', async () => {
  for (const raw of ['["old"]', '{bad', null]) {
    let removed;
    await resetPairing({
      getItem: async (key) => {
        assert.equal(key, 'sessions:master-list');
        return raw;
      },
      multiRemove: async (keys) => { removed = keys; },
    });
    assert.ok(removed.includes('pending_session_request'));
    assert.ok(removed.includes('cache_eth_accounts'));
    assert.ok(removed.includes('multichain-transport'));
    assert.equal(removed.includes('session:old'), raw === '["old"]');
    assert.ok(!removed.includes('session:unrelated'));
  }
});

test('a transport timeout only retries after consent and a reconnect, at most once', async () => {
  const steps = [];
  const timedOut = async () => {
    steps.push('sign');
    throw new Error('RPCErr53: RPC Client invoke method reason (Transport request timed out)');
  };
  const ask = async () => { steps.push('ask'); };
  const reconnect = async () => { steps.push('reconnect'); };
  await assert.rejects(signWithRecovery(timedOut, ask, reconnect), /timed out/);
  assert.deepEqual(steps, ['sign', 'ask', 'reconnect', 'sign']);
  steps.length = 0;
  await assert.rejects(signWithRecovery(async () => { throw Error('User rejected'); }, ask, reconnect), /rejected/);
  assert.deepEqual(steps, []);
  await assert.rejects(signWithRecovery(timedOut, async () => { throw Error('cancel'); }, reconnect), /cancel/);
  assert.deepEqual(steps, ['sign']);
});
