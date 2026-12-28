import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { signNfcChallenge } from '../../serverless/claims.js';

test('NFC detects disabled hardware, then reads organizer URI and text records and releases the reader', async (t) => {
  // Replace the physical radio only. Use the installed native library's NDEF codec.
  const codec = new URL('../node_modules/react-native-nfc-manager/dist/ndef-lib/index.js', import.meta.url);
  const mock = `
    import Ndef from '${codec.href}';
    export { Ndef };
    export const NfcTech = { Ndef: 'Ndef' };
    export default {
      enabled: false, reads: 0, cancelled: 0,
      isSupported: async () => true,
      isEnabled: async function () { return this.enabled; },
      start: async () => {},
      requestTechnology: async function () { this.reads++; },
      getTag: async function () { return { ndefMessage: this.records }; },
      cancelTechnologyRequest: async function () { this.cancelled++; }
    };
  `;
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === './scan' && context.parentURL?.endsWith('/lib/nfc.ts'))
        return next('./scan.ts', context);
      const source = name === 'react-native-nfc-manager' ? mock :
        name === 'react-native' ? 'export const Platform = { OS: "android" };' : null;
      if (!source) return next(name, context);
      return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(source) };
    },
  });
  t.after(() => hooks.deregister());
  const { getNfcStatus, readNfcAttendanceTag } = await import('./lib/nfc.ts');
  const { default: radio, Ndef } = await import('react-native-nfc-manager');
  assert.deepEqual(await getNfcStatus(), { supported: true, enabled: false });
  assert.equal(radio.reads, 0);
  radio.enabled = true;
  assert.deepEqual(await getNfcStatus(), { supported: true, enabled: true });
  const token = await signNfcChallenge('a'.repeat(32), 4, crypto.randomUUID(), 123456, 'b'.repeat(32));
  for (const record of [Ndef.uriRecord('kairo://nfc?c=' + token), Ndef.textRecord(token)]) {
    // The native bridge returns the type as bytes, unlike the JS record builder.
    radio.records = [{ ...record, type: [record.type.charCodeAt(0)] }];
    assert.equal(await readNfcAttendanceTag(), token);
  }
  radio.records = [Ndef.textRecord('unrelated')];
  await assert.rejects(readNfcAttendanceTag(), /valid Kairo attendance challenge/);
  assert.equal(radio.cancelled, 3);
});
