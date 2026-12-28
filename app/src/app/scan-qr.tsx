import { useCallback, useRef, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path } from 'react-native-svg';
import { Pressable } from '../components/Motion';
import { KairoButton, StatusPill } from '../components/KairoUI';
import { WalletSheet } from '../components/WalletSheet';
import { scanDestination } from '../lib/scan';
import { API_BASE_URL, kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { COLORS, FONTS } from '../theme/tokens';

type Result = Exclude<ReturnType<typeof scanDestination>, { kind: 'event' | 'redeem' | 'invalid' }>;

export default function ScanQrScreen() {
  const { eventId } = useLocalSearchParams<{ eventId?: string }>();
  const { session, events, showToast } = useKairo();
  const [permission, requestPermission, checkPermission] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [torch, setTorch] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const locked = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 0.72, height * 0.55, 350);

  useFocusEffect(useCallback(() => {
    setActive(AppState.currentState === 'active');
    const listener = AppState.addEventListener('change', (state) => {
      setActive(state === 'active');
      if (state === 'active') void checkPermission();
      else setTorch(false);
    });
    return () => {
      listener.remove();
      setActive(false);
    };
  }, [checkPermission]));

  function handleBarcode({ data }: { data: string }) {
    if (locked.current || !active || !data.trim()) return;
    const parsed = scanDestination(data, API_BASE_URL);
    if (parsed.kind === 'invalid') {
      setError('Invalid attendance code. Try the organizer’s latest QR.');
      return;
    }
    if (eventId && (parsed.kind === 'redeem' || ('eventId' in parsed && parsed.eventId !== Number(eventId)))) {
      setError('Scan the attendance code for this event.');
      return;
    }
    locked.current = true;
    void Haptics.selectionAsync();
    setError('');
    setTorch(false);
    if (parsed.kind === 'redeem') router.replace('/redeem/' + parsed.token);
    else if (parsed.kind === 'event') router.replace('/event/' + parsed.eventId);
    else setResult(parsed);
  }

  async function mint() {
    if (result?.kind !== 'qr' || submitting) return;
    if (!session) return setWalletSheetOpen(true);
    setSubmitting(true);
    setError('');
    try {
      const res = await kairoApi.claimEvent(result.eventId, { permanentConsent: true, qr: result.qrToken });
      router.replace('/claim/' + res.ticket + '?eventId=' + result.eventId);
    } catch (err: any) {
      setError(err?.message || 'QR validation failed. Scan the current code again.');
    } finally {
      setSubmitting(false);
    }
  }

  const scanning = permission?.granted && !result;
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      {scanning && active && (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          onMountError={() => setError('Camera unavailable. Close other camera apps and try again.')}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleBarcode}
        />
      )}
      {scanning && (
        <View style={styles.center} pointerEvents="none">
          <View style={{ width: size, height: size }}>
            <View style={[styles.mask, { borderWidth: Math.max(width, height), inset: -Math.max(width, height) }]} />
            <Svg width={size} height={size} viewBox="0 0 280 280">
              <Path d="M4 50V24Q4 4 24 4H50 M230 4H256Q276 4 276 24V50 M276 230V256Q276 276 256 276H230 M50 276H24Q4 276 4 256V230"
                fill="none" stroke={COLORS.highlight} strokeWidth={5} strokeLinecap="round" />
            </Svg>
          </View>
        </View>
      )}
      <SafeAreaView style={{ flex: 1 }}>
        <View style={styles.header}>
          <Pressable accessibilityLabel="Close QR scanner" accessibilityRole="button" style={styles.control} onPress={() => router.back()}>
            <Svg width={24} height={24}><Path d="M6 6L18 18M18 6L6 18" stroke="white" strokeWidth={2} strokeLinecap="round" /></Svg>
          </Pressable>
          <Text style={styles.title}>{result ? 'QR result' : 'Scan QR'}</Text>
          {scanning ? (
            <Pressable accessibilityLabel="Flashlight" accessibilityRole="switch" accessibilityState={{ checked: torch }}
              style={[styles.control, torch && { backgroundColor: COLORS.highlight }]} onPress={() => setTorch(!torch)}>
              <Svg width={24} height={24}><Path d="M14 2L5 14H11L10 22L19 10H13Z" stroke={torch ? COLORS.ink : 'white'} fill="none" strokeWidth={2} strokeLinejoin="round" /></Svg>
            </Pressable>
          ) : <View style={{ width: 48 }} />}
        </View>
        {scanning ? (
          <View style={styles.hint}>
            <Text style={styles.hintText} accessibilityLiveRegion="polite">{error || 'Center a QR code in the frame'}</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.card}>
              {!permission ? <Text>Checking camera access…</Text> : !permission.granted ? (
                <>
                  <Text style={styles.heading}>Allow camera access</Text>
                  <Text style={styles.body}>Use your camera to scan event codes, invites and links.</Text>
                  <KairoButton label={permission.canAskAgain ? 'Allow camera' : 'Open settings'}
                    onPress={permission.canAskAgain ? requestPermission : Linking.openSettings} />
                </>
              ) : result && (
                <>
                  {result.kind === 'qr' ? (
                    <>
                      <StatusPill label="Code scanned" tone="accent" />
                      <Text style={styles.heading}>{events.find((e) => e.id === result.eventId)?.title || 'Event #' + result.eventId}</Text>
                      <Text style={styles.body}>Kairo will verify the code. Minting permanently links this public POAP to your wallet.</Text>
                      <KairoButton label={session ? 'Verify and mint' : 'Sign in to mint'} loading={submitting} onPress={mint} />
                    </>
                  ) : result.kind === 'link' ? (
                    <>
                      <Text style={styles.heading}>{result.title}</Text>
                      <Text selectable style={styles.body}>{result.url}</Text>
                      <KairoButton label="Open link" onPress={() => void Linking.openURL(result.url).catch(() => setError('No app could open this link.'))} />
                    </>
                  ) : (
                    <>
                      <Text style={styles.heading}>Scanned text</Text>
                      <Text selectable style={styles.body}>{result.text}</Text>
                      <KairoButton label="Copy text" onPress={() => void Clipboard.setStringAsync(result.text)
                        .then(() => showToast('Copied')).catch(() => setError('Couldn’t copy text.'))} />
                    </>
                  )}
                  {!!error && <Text style={{ color: COLORS.danger }}>{error}</Text>}
                  <KairoButton label="Scan again" variant="outline" disabled={submitting} onPress={() => {
                    locked.current = false;
                    setResult(null);
                    setError('');
                  }} />
                </>
              )}
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
      <WalletSheet visible={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#16121D' },
  center: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  mask: { position: 'absolute', borderColor: 'rgba(12,8,20,0.53)' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 8 },
  control: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#18142099', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FONTS.headingBold, fontSize: 20, color: 'white' },
  hint: { marginTop: 'auto', marginBottom: 28, marginHorizontal: 24, alignSelf: 'center' },
  hintText: { textAlign: 'center', fontFamily: FONTS.bodySemi, color: 'white', fontSize: 16, padding: 14, borderRadius: 22, backgroundColor: '#181420BB' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  card: { backgroundColor: COLORS.paper, borderRadius: 24, padding: 24, gap: 16 },
  heading: { fontFamily: FONTS.headingBold, fontSize: 24, color: COLORS.ink },
  body: { fontFamily: FONTS.body, fontSize: 16, lineHeight: 23, color: COLORS.muted },
});
