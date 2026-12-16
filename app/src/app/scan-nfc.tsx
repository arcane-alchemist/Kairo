import {Pressable} from '../components/Motion';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { KairoButton, StatusPill } from '../components/KairoUI';
import { WalletSheet } from '../components/WalletSheet';
import { kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import {
  cancelNfcScan,
  extractNfcChallenge,
  getNfcStatus,
  openNfcSettings,
  readNfcAttendanceTag,
  type NfcHardwareStatus,
} from '../lib/nfc';
import { attendanceId } from '../lib/scan';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

export default function ScanNfcScreen() {
  const { c: initialChallenge, eventId: eventIdParam } = useLocalSearchParams<{ c?: string; eventId?: string }>();
  const { session, events, showToast } = useKairo();
  const [nfcStatus, setNfcStatus] = useState<NfcHardwareStatus | null>(null);
  const [scanning, setScanning] = useState(false);
  const [challenge, setChallenge] = useState(() => (initialChallenge ? extractNfcChallenge(initialChallenge) || '' : ''));
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const checkHardware = useCallback(async () => {
    const status = await getNfcStatus();
    setNfcStatus(status);
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void checkHardware();
    }, 0);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void checkHardware();
    });
    return () => {
      sub.remove();
      clearTimeout(initial);
      void cancelNfcScan();
    };
  }, [checkHardware]);

  const parsedEventId = attendanceId(challenge, 'nfc');
  const matchedEvent = parsedEventId ? events.find(e => e.id === parsedEventId) : undefined;

  const startScan = async () => {
    setError('');
    setScanning(true);
    try {
      const token = await readNfcAttendanceTag();
      if (eventIdParam && attendanceId(token, 'nfc') !== Number(eventIdParam)) {
        throw new Error('That tag belongs to another event.');
      }
      setConsent(false);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setChallenge(token);
      showToast('NFC attendance tag read!');
    } catch (err: any) {
      setError(err?.message || 'NFC scan failed.');
    } finally {
      setScanning(false);
      void checkHardware();
    }
  };

  const handleMint = async () => {
    if (!challenge || !parsedEventId) return;
    if (!session) {
      setWalletSheetOpen(true);
      return;
    }
    if (!consent) {
      showToast('Confirm permanent collectible consent first.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await kairoApi.claimEvent(parsedEventId, {
        permanentConsent: true,
        nfcChallenge: challenge,
      });
      router.replace(`/claim/${res.ticket}?eventId=${parsedEventId}`);
    } catch (err: any) {
      setError(err?.message || 'NFC verification failed. Tap the organizer tag again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        <Text style={styles.topTitle}>NFC Attendance</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {nfcStatus && !nfcStatus.supported ? (
          <View style={styles.card}>
            <StatusPill label="NFC Unavailable" tone="danger" />
            <Text style={styles.heading}>NFC not supported</Text>
            <Text style={styles.body}>
              This Android device does not have NFC hardware. Use Rotating QR or an invite link instead.
            </Text>
            <KairoButton label="Scan Rotating QR instead" variant="dark" onPress={() => router.replace('/scan-qr')} />
          </View>
        ) : nfcStatus && !nfcStatus.enabled ? (
          <View style={styles.card}>
            <StatusPill label="NFC Disabled" tone="warning" />
            <Text style={styles.heading}>Turn on NFC</Text>
            <Text style={styles.body}>
              Enable NFC in Android Settings, then return here to tap the organizer’s attendance tag.
            </Text>
            <KairoButton label="Open NFC Settings" variant="dark" onPress={openNfcSettings} />
            <KairoButton label="Re-check NFC status ↻" variant="light" onPress={checkHardware} />
          </View>
        ) : !challenge ? (
          <View style={styles.card}>
            <StatusPill label={scanning ? 'Listening for NFC tag…' : 'NFC Ready'} tone="accent" />
            <Text style={styles.heading}>Tap the event tag</Text>
            <Text style={styles.body}>
              Hold the back of your Android phone near the organizer’s Kairo NFC tag to read the signed attendance challenge.
            </Text>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <KairoButton
              label={scanning ? 'Hold phone near tag…' : 'Scan NFC tag'}
              variant="dark"
              loading={scanning}
              onPress={startScan}
            />
            {scanning ? (
              <KairoButton label="Cancel scan" variant="outline" onPress={() => cancelNfcScan()} />
            ) : null}
          </View>
        ) : (
          <View style={styles.card}>
            <StatusPill label="Tag scanned" tone="success" />
            <Text style={styles.heading}>{matchedEvent?.title || `Event #${parsedEventId}`}</Text>
            <Text style={styles.body}>
              Kairo will check the tag before issuing your badge.
            </Text>
            <View style={styles.consentRow}>
              <Switch
                accessibilityLabel="I agree to mint this permanent public badge"
                value={consent}
                onValueChange={setConsent}
                trackColor={{ false: COLORS.lineStrong, true: COLORS.ink }}
                thumbColor={consent ? COLORS.accent : COLORS.paper}
              />
              <Text style={styles.consentText}>
                I want this permanent public badge in my wallet.
              </Text>
            </View>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <KairoButton
              label={session ? 'Verify and mint' : 'Sign in to mint'}
              variant="dark"
              disabled={Boolean(session) && !consent}
              loading={submitting}
              onPress={handleMint}
            />
            <KairoButton
              label="Tap another tag"
              variant="light"
              onPress={() => {
                setChallenge('');
                setError('');
              }}
            />
          </View>
        )}
      </ScrollView>
      <WalletSheet visible={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  topTitle: { fontFamily: FONTS.headingBold, fontSize: 17, color: COLORS.ink },
  content: { padding: SPACING.lg, gap: SPACING.md },
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: SPACING.md,
  },
  heading: { fontFamily: FONTS.headingBold, fontSize: 24, color: COLORS.ink },
  body: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.muted },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
  consentText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.ink },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
});
