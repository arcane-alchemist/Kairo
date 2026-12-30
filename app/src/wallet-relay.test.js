import assert from 'node:assert/strict';
import test from 'node:test';
import { DappClient as ProtocolClient } from '@metamask/mobile-wallet-protocol-dapp-client';
import { DappClient, walletReady } from './lib/wallet-relay.ts';

test('wallet handoff waits for subscription and publication, never resends a request', async (t) => {
  const subscription = Promise.withResolvers();
  const publication = Promise.withResolvers();
  const transport = { on() {}, subscribe: () => subscription.promise };
  const send = t.mock.method(ProtocolClient.prototype, 'sendRequest', () => publication.promise);
  const client = new DappClient({ transport });
  let opened = false;
  const pending = walletReady('connect').then(() => { opened = true; });
  const ready = transport.subscribe('test');
  await Promise.resolve();
  assert.equal(opened, false);
  subscription.resolve();
  await Promise.all([ready, pending]);
  assert.equal(opened, true);

  const result = client.sendRequest({});
  assert.equal(walletReady('sign'), publication.promise);
  publication.resolve();
  await result;
  assert.equal(send.mock.callCount(), 1);
});

test('a failed subscription cannot open a stale wallet link', async () => {
  const transport = { on() {}, subscribe: async () => { throw new Error('offline'); } };
  new DappClient({ transport });
  await Promise.all([
    assert.rejects(walletReady('connect'), /offline/),
    assert.rejects(transport.subscribe('test'), /offline/),
  ]);
});

test('signing handoff uses only the acknowledged live session and suppresses late callbacks', async t => {
  const transport = { on() {}, subscribe: async () => {} };
  const first = Promise.withResolvers();
  const second = Promise.withResolvers();
  const send = t.mock.method(ProtocolClient.prototype, 'sendRequest', () => first.promise);
  const client = new DappClient({ transport });
  client.session = { id: 'test-id' };
  const links = [];
  client.onNextPublication(link => links.push(link));
  const pending = client.sendRequest({});
  assert.deepEqual(links, []);
  first.resolve();
  await pending;
  assert.deepEqual(links, ['metamask://connect/mwp?id=test-id']);
  send.mock.mockImplementation(() => second.promise);
  const cancel = client.onNextPublication(link => links.push(link));
  const late = client.sendRequest({});
  cancel();
  second.resolve();
  await late;
  assert.equal(links.length, 1);
  assert.equal(send.mock.callCount(), 2);
});
