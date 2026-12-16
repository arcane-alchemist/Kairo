import { attendanceId } from './scan';
import { Platform } from 'react-native';
import NfcManager, { Ndef, NfcTech } from 'react-native-nfc-manager';

export interface NfcHardwareStatus {
  supported: boolean;
  enabled: boolean;
}

let started = false;

async function ensureStarted() {
  if (Platform.OS !== 'android') return false;
  const supported = await NfcManager.isSupported();
  if (!supported) return false;
  if (!started) {
    await NfcManager.start();
    started = true;
  }
  return true;
}

export async function getNfcStatus(): Promise<NfcHardwareStatus> {
  try {
    const supported = await ensureStarted();
    if (!supported) return { supported: false, enabled: false };
    const enabled = await NfcManager.isEnabled();
    return { supported: true, enabled };
  } catch {
    return { supported: false, enabled: false };
  }
}

export async function openNfcSettings() {
  try {
    await NfcManager.goToNfcSetting();
  } catch {
    // Ignore on unsupported platforms
  }
}

export function extractNfcChallenge(rawPayload: string): string | null {
  const trimmed = rawPayload.trim();
  if (attendanceId(trimmed, 'nfc')) return trimmed;
  try {
    const url = new URL(trimmed);
    const challenge = url.searchParams.get('c') || url.searchParams.get('challenge');
    return challenge && attendanceId(challenge, 'nfc') ? challenge : null;
  } catch {
    return null;
  }
}

export async function readNfcAttendanceTag(): Promise<string> {
  const status = await getNfcStatus();
  if (!status.supported) {
    throw new Error('This Android device does not have NFC hardware.');
  }
  if (!status.enabled) {
    throw new Error('NFC is turned off. Enable NFC in Android Settings and try again.');
  }

  try {
    await NfcManager.requestTechnology(NfcTech.Ndef);
    const tag = await NfcManager.getTag();
    const records = tag?.ndefMessage || [];
    for (const record of records) {
      const payload = new Uint8Array(record.payload);
      let decoded = '';
      if (record.tnf === Ndef.TNF_WELL_KNOWN && record.type?.[0] === 0x55) {
        decoded = Ndef.uri.decodePayload(payload) || '';
      } else if (record.tnf === Ndef.TNF_WELL_KNOWN && record.type?.[0] === 0x54) {
        decoded = Ndef.text.decodePayload(payload) || '';
      } else {
        decoded = String.fromCharCode(...payload);
      }
      const challenge = extractNfcChallenge(decoded);
      if (challenge) return challenge;
    }
    throw new Error('This NFC tag does not contain a valid Kairo attendance challenge.');
  } catch (err: any) {
    if (err?.message?.includes('cancelled') || err?.constructor?.name === 'UserCancel') {
      throw new Error('NFC scan was cancelled.');
    }
    throw err instanceof Error ? err : new Error('Could not read NFC tag. Hold the phone steady near the tag.');
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}

export async function writeNfcAttendanceTag(ndefUri: string): Promise<void> {
  const status = await getNfcStatus();
  if (!status.supported) {
    throw new Error('This Android device does not have NFC hardware.');
  }
  if (!status.enabled) {
    throw new Error('NFC is turned off. Enable NFC in Android Settings and try again.');
  }

  try {
    await NfcManager.requestTechnology(NfcTech.Ndef);
    const bytes = Ndef.encodeMessage([Ndef.uriRecord(ndefUri)]);
    if (!bytes) throw new Error('Could not encode NFC attendance challenge.');
    await NfcManager.ndefHandler.writeNdefMessage(bytes);
  } catch (err: any) {
    if (err?.message?.includes('cancelled') || err?.constructor?.name === 'UserCancel') {
      throw new Error('NFC write was cancelled.');
    }
    throw err instanceof Error ? err : new Error('Failed to write NFC tag. Make sure the tag is writable.');
  } finally {
    await NfcManager.cancelTechnologyRequest().catch(() => {});
  }
}

export async function cancelNfcScan() {
  await NfcManager.cancelTechnologyRequest().catch(() => {});
}
