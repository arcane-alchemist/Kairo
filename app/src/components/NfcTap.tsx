import { useCallback, useState } from 'react';
import { AppState, BackHandler, Platform, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import NfcManager, { NfcEvents } from 'react-native-nfc-manager';
import { attendanceId } from '../lib/scan';
import { cancelNfcScan, getNfcStatus, openNfcSettings, readNfcAttendanceTag } from '../lib/nfc';
import { COLORS, FONTS } from '../theme/tokens';
import { KairoButton } from './KairoUI';

type State = 'idle' | 'checking' | 'ready' | 'off' | 'unsupported';

export function NfcTap({ eventId, disabled = false, onTag, label = 'Tap NFC tag' }: {
  eventId?: number;
  disabled?: boolean;
  onTag?: (token: string) => void;
  label?: string;
}) {
  const [armed, setArmed] = useState(false);
  const [state, setState] = useState<State>('idle');
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    if (!armed || disabled) return;
    let live = true;
    let reading = false;
    let checking = false;
    const scan = async () => {
      if (!live || reading || checking || AppState.currentState !== 'active') return;
      checking = true;
      const hardware = await getNfcStatus();
      checking = false;
      if (!live || AppState.currentState !== 'active') return;
      if (!hardware.supported) return setState('unsupported');
      if (!hardware.enabled) return setState('off');
      reading = true;
      setState('ready');
      try {
        const token = await readNfcAttendanceTag();
        if (!live) return;
        if (eventId && attendanceId(token, 'nfc') !== eventId) throw Error('That tag belongs to another event.');
        void Haptics.selectionAsync();
        if (onTag) onTag(token);
        else router.push({ pathname: '/scan-nfc', params: { c: token, ...(eventId ? { eventId } : {}) } });
      } catch (e) {
        if (!live) return;
        const status = await getNfcStatus();
        if (!live) return;
        if (status.supported && !status.enabled) {
          setState('off');
          return;
        }
        setError(e instanceof Error ? e.message : 'Could not read the NFC tag. Try again.');
      } finally {
        reading = false;
      }
      if (live) setArmed(false);
    };
    void scan();
    const app = AppState.addEventListener('change', (next) => {
      if (next === 'active') void scan();
    });
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setArmed(false);
      return true;
    });
    if (Platform.OS === 'android') {
      NfcManager.setEventListener(NfcEvents.StateChanged, ({ state }) => {
        if (state === 'off') {
          setState('off');
          if (reading) void cancelNfcScan();
        }
        if (state === 'on') void scan();
      });
    }
    return () => {
      live = false;
      app.remove();
      back.remove();
      if (Platform.OS === 'android') NfcManager.setEventListener(NfcEvents.StateChanged, null);
      if (reading) void cancelNfcScan();
    };
  }, [armed, disabled, eventId, onTag]));

  // Leaving the screen ends the scan. Returning should never restart an old request.
  useFocusEffect(useCallback(() => () => setArmed(false), []));

  const status = !armed ? 'idle' : state;
  const text = {
    idle: label, checking: 'Checking NFC…', ready: 'NFC ready to scan',
    off: 'Enable NFC to mint', unsupported: 'NFC unavailable',
  }[status];
  return (
    <View style={{ gap: 6 }}>
      <KairoButton label={text} variant={status === 'ready' ? 'accent' : 'light'}
        disabled={disabled || status === 'checking'} onPress={() => {
          if (status === 'off') return void openNfcSettings();
          if (armed) return setArmed(false);
          setError('');
          setState('checking');
          setArmed(true);
        }} />
      {(armed || !!error) && (
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: FONTS.body, color: error ? COLORS.danger : COLORS.muted, textAlign: 'center' }}>
          {error || (status === 'ready' ? 'Hold your phone near the tag. Tap again to cancel.'
            : status === 'off' ? 'Tap to open NFC settings. Scanning starts when you return.'
            : status === 'unsupported' ? 'Use a QR code or an event link on this phone.' : '')}
        </Text>
      )}
    </View>
  );
}
