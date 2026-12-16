import {Pressable} from '../components/Motion';
import Animated, { useReducedMotion, useSharedValue, useAnimatedStyle, withRepeat, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import React, { useRef, useState } from 'react';
import { Linking, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { KairoButton, StatusPill } from '../components/KairoUI';
import { WalletSheet } from '../components/WalletSheet';
import { parseScan } from '../lib/scan';
import { API_BASE_URL, kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

function Viewfinder() {
  const reduce = useReducedMotion();
  const sweep = useSharedValue(0);
  React.useEffect(() => {
    if (!reduce) sweep.value = withRepeat(withTiming(188, { duration: 1600 }), -1, true);
  }, [reduce, sweep]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.value }] }));
  return <View style={styles.reticle} pointerEvents="none">
    {!reduce && <Animated.View style={[{ height: 2, margin: 7, backgroundColor: COLORS.accent }, line]} />}
  </View>;
}

export default function ScanQrScreen() {
  const { eventId: eventIdParam } = useLocalSearchParams<{ eventId?: string }>();
  const { session, events, showToast } = useKairo();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState<{ eventId: number; qrToken: string } | null>(null);
  const [consent, setConsent] = useState(false);
  const locked = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const matchedEvent = scanned ? events.find(e => e.id === scanned.eventId) : undefined;

  const handleBarcode = ({ data }: { data: string }) => {
    if (locked.current || scanned) return;
    const parsed = parseScan(data, API_BASE_URL);
    if (!parsed) {
      setError('Scan a Kairo event or invite code.');
      return;
    }
    if (eventIdParam && (parsed.kind === 'redeem' || parsed.eventId !== Number(eventIdParam))) {
      setError('Scan the attendance code for this event.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    locked.current = true;
    setError('');
    if (parsed.kind === 'redeem') router.replace(`/redeem/${parsed.token}`);
    else if (parsed.kind === 'event') router.replace(`/event/${parsed.eventId}`);
    else setScanned(parsed);
  };

  const handleMint = async () => {
    if (!scanned) return;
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
      const res = await kairoApi.claimEvent(scanned.eventId, {
        permanentConsent: true,
        qr: scanned.qrToken,
      });
      router.replace(`/claim/${res.ticket}?eventId=${scanned.eventId}`);
    } catch (err: any) {
      setError(err?.message || 'QR validation failed. Scan the live rotating QR again.');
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
        <Text style={styles.topTitle}>Scan a QR code</Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!permission ? (
          <Text style={styles.body}>Checking camera permission…</Text>
        ) : !permission.granted ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Camera access needed</Text>
            <Text style={styles.body}>
              Allow camera access to scan the organizer’s live rotating attendance QR code.
            </Text>
            <KairoButton label={permission.canAskAgain ? 'Allow camera' : 'Open settings'} variant="dark"
              onPress={permission.canAskAgain ? requestPermission : Linking.openSettings} />
          </View>
        ) : !scanned ? (
          <View style={styles.scannerWrap}>
            <View style={styles.cameraFrame}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                onMountError={() => setError('Camera unavailable. Close other camera apps and reopen this scanner.')}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={handleBarcode}
              />
              <Viewfinder />
            </View>
            <Text style={styles.scanHint}>
              Scan a live event code or your Kairo invite.
            </Text>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        ) : (
          <View style={styles.card}>
            <StatusPill label="Code scanned" tone="accent" />
            <Text style={styles.heading}>{matchedEvent?.title || `Event #${scanned.eventId}`}</Text>
            <Text style={styles.body}>
              Kairo will check the code before issuing your badge.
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
              label="Scan again"
              variant="light"
              onPress={() => {
                locked.current = false;
                setConsent(false);
                setScanned(null);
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
  scannerWrap: { gap: SPACING.md, alignItems: 'center' },
  cameraFrame: {
    width: '100%',
    height: 360,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: COLORS.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#12081B',
  },
  reticle: {
    width: 210,
    height: 210,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: COLORS.accent,
  },
  scanHint: { fontFamily: FONTS.bodyMedium, fontSize: 14, color: COLORS.ink, textAlign: 'center' },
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
