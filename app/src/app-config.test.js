import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('app.json configures college.kairo.nativeapp with CAMERA, NFC, and kairo scheme', () => {
  const cfg = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8'));
  assert.equal(cfg.expo.android.package, 'college.kairo.nativeapp');
  assert.equal(cfg.expo.scheme, 'kairo');
  assert.ok(cfg.expo.android.permissions.includes('android.permission.CAMERA'));
  assert.ok(cfg.expo.android.permissions.includes('android.permission.NFC'));
});
