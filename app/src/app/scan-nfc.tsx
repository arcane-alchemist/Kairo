import { Pressable } from '../components/Motion';
import { NfcTap } from '../components/NfcTap';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { KairoButton, StatusPill } from '../components/KairoUI';
import { WalletSheet } from '../components/WalletSheet';
import { kairoApi } from '../lib/api';
import { useKairo } from '../lib/kairo-context';
import { extractNfcChallenge } from '../lib/nfc';
import { attendanceId } from '../lib/scan';
import { COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';

export default function ScanNfcScreen() {
  const { c: initialChallenge, eventId: eventIdParam } = useLocalSearchParams<{
    c?: string;
    eventId?: string;
  }>();
  const { session, events } = useKairo();
  const [challenge, setChallenge] = useState(() =>
    initialChallenge ? extractNfcChallenge(initialChallenge) || '' : '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const parsedEventId = attendanceId(challenge, 'nfc');
  const matchedEvent = parsedEventId ? events.find((e) => e.id === parsedEventId) : undefined;

  const handleMint = async () => {
    if (!challenge || !parsedEventId) return;
    if (!session) {
      setWalletSheetOpen(true);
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
        {!parsedEventId || (eventIdParam && Number(eventIdParam) !== parsedEventId) ? (
          <Text style={styles.errorText}>Invalid NFC tag. Go back and tap the organizer’s tag again.</Text>
        ) : (
          <View style={styles.card}>
            <StatusPill label="Tag scanned" tone="success" />
            <Text style={styles.heading}>{matchedEvent?.title || `Event #${parsedEventId}`}</Text>
            <Text style={styles.body}>Kairo will check the tag before issuing your badge.</Text>
            <Text style={styles.body}>
              Minting permanently links this public POAP to your connected wallet.
            </Text>
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
            <KairoButton
              label={session ? 'Verify and mint' : 'Sign in to mint'}
              variant="dark"
              loading={submitting}
              onPress={handleMint}
            />
            <NfcTap label="Tap another tag" disabled={submitting}
              eventId={eventIdParam ? Number(eventIdParam) : undefined} onTag={setChallenge} />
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
  errorText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    color: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
});
