import assert from 'node:assert/strict';
import test from 'node:test';
import { metaMaskLink } from './lib/wallet-link.ts';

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
