import {Pressable} from '../../components/Motion';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { EventArtwork } from '../../components/EventCard';
import { ErrorBanner, KairoButton, LoadingBlock } from '../../components/KairoUI';
import { WalletSheet } from '../../components/WalletSheet';
import { kairoApi } from '../../lib/api';
import { useKairo } from '../../lib/kairo-context';
import type { KairoEvent } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function RedeemLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session, showToast } = useKairo();
  const [event, setEvent] = useState<KairoEvent | null>(null);
  const [linkState, setLinkState] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  useEffect(() => {
    if (!token) return;
    kairoApi
      .redeemToken(token)
      .then(res => {
        setEvent(res.event);
        setLinkState(res.state);
      })
      .catch(err => setError(err?.message || 'Link unavailable.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleRedeem = async () => {
    if (!session) {
      setWalletSheetOpen(true);
      return;
    }
    if (!consent) {
      showToast('Confirm permanent collectible consent first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await kairoApi.redeemClaim(token);
      router.replace(`/claim/${res.ticket}?eventId=${event?.id || ''}`);
    } catch (err: any) {
      showToast(err?.message || 'Could not redeem link.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.replace('/(tabs)/gallery')}>
          <Text style={styles.backText}>← Home</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <LoadingBlock label="Checking invite link…" />
        ) : error || !event ? (
          <ErrorBanner message={error || 'Link unavailable'} />
        ) : (
          <View style={styles.card}>
            <Text style={styles.eyebrow}>SINGLE-USE RECIPIENT LINK</Text>
            <Text style={styles.title}>{event.title}</Text>
            <View style={styles.artWrap}>
              <EventArtwork uri={event.image} size={170} />
            </View>
            <Text style={styles.body}>{event.description}</Text>
            <Text style={styles.note}>
              {linkState === 'issued'
                ? 'This link works for whoever claims it first.'
                : `Link status: ${linkState}`}
            </Text>

            <View style={styles.consentRow}>
              <Switch
                value={consent}
                onValueChange={setConsent}
                trackColor={{ false: COLORS.lineStrong, true: COLORS.ink }}
                thumbColor={consent ? COLORS.accent : COLORS.paper}
              />
              <Text style={styles.consentText}>
                I want this permanent, public POAP minted to my connected wallet.
              </Text>
            </View>

            <KairoButton
              label={session ? 'Mint POAP ↗' : 'Connect wallet to mint ↗'}
              variant="dark"
              loading={submitting}
              disabled={linkState !== 'issued'}
              onPress={handleRedeem}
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
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  content: { padding: SPACING.lg },
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: SPACING.md,
  },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.2, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 26, color: COLORS.ink },
  artWrap: { alignItems: 'center', paddingVertical: SPACING.sm },
  body: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.ink },
  note: { fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.muted },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
  consentText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.ink },
});
