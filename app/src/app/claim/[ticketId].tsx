import { Pressable } from '../../components/Motion';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FlipInYRight, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { BadgeSvg } from '../../components/KairoArt';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { EventArtwork } from '../../components/EventCard';
import { ErrorBanner, KairoButton, LoadingBlock, StatusPill } from '../../components/KairoUI';
import { collections } from '../../lib/collection-cache';
import { kairoApi } from '../../lib/api';
import { useKairo } from '../../lib/kairo-context';
import type { ClaimRecord } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function ClaimStatusScreen() {
  const { ticketId, eventId } = useLocalSearchParams<{ ticketId: string; eventId?: string }>();
  const { events, config, addNftToMetaMask, showToast } = useKairo();
  const [claim, setClaim] = useState<ClaimRecord | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const event = events.find((e) => e.id === Number(claim?.event_id || eventId));
  const reduced = useReducedMotion();
  const inFlight = useRef(false);

  const fetchStatus = useCallback(async () => {
    if (!ticketId || inFlight.current) return;
    inFlight.current = true;
    try {
      const row = await kairoApi.getClaim(ticketId);
      if (row.wallet && row.status !== 'failed') collections.invalidate(row.wallet);
      setClaim(row);
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Could not check mint status.');
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [ticketId]);

  const done = claim?.status === 'confirmed' || claim?.status === 'failed';
  useEffect(() => {
    if (done) return;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let attempts = 0;
    const poll = async () => {
      if (stopped || AppState.currentState !== 'active') return;
      await fetchStatus();
      if (stopped || AppState.currentState !== 'active') return;
      clearTimeout(timer);
      const delay = [2000, 3000, 4000, 5000][attempts++] ?? 6500;
      timer = setTimeout(poll, delay + Math.random() * 600);
    };
    void poll();
    const sub = AppState.addEventListener('change', (state) => {
      clearTimeout(timer);
      if (state === 'active') void poll();
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      sub.remove();
    };
  }, [fetchStatus, done]);

  const importContract = claim?.contractAddress;
  const txUrl =
    claim?.tx_hash && config?.explorerUrl
      ? `${config.explorerUrl.replace(/\/+$/, '')}/tx/${claim.tx_hash}`
      : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.replace('/(tabs)/gallery')} accessibilityRole="button">
          <Text style={styles.backText}>← Gallery</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading && !claim ? (
          <LoadingBlock label="Creating your POAP on Sepolia…" />
        ) : error && !claim ? (
          <ErrorBanner message={error} onRetry={fetchStatus} />
        ) : claim?.status === 'confirmed' ? (
          <View style={styles.card}>
            <View style={styles.artWrap}>
              <Animated.View entering={reduced ? undefined : ZoomIn.duration(480)} style={styles.halo} />
              <Animated.View entering={reduced ? undefined : FlipInYRight.duration(680)}>
                {event?.image ? <EventArtwork uri={event.image} size={168} /> : <BadgeSvg size={168} />}
              </Animated.View>
            </View>
            <Animated.View
              entering={reduced ? undefined : FadeInDown.delay(350).duration(300)}
              style={styles.receipt}
            >
              <Text accessibilityLiveRegion="polite" style={styles.title}>
                Badge collected
              </Text>
              <Text style={styles.eventTitle}>{event?.title || `Event #${claim.event_id}`}</Text>
              <Text style={styles.body}>Token #{claim.token_id} confirmed on Sepolia.</Text>
            </Animated.View>
            <KairoButton label="View my collection" onPress={() => router.replace('/(tabs)/gallery')} />
            {importContract && claim.token_id ? (
              <KairoButton
                label="Add to MetaMask"
                variant="light"
                onPress={async () => {
                  try {
                    await addNftToMetaMask(importContract, String(claim.token_id));
                  } catch (err: any) {
                    showToast(err?.message || 'Could not open MetaMask import.');
                  }
                }}
              />
            ) : null}
            {txUrl ? (
              <KairoButton
                label="View on Etherscan ↗"
                variant="light"
                onPress={() => Linking.openURL(txUrl)}
              />
            ) : null}
          </View>
        ) : claim?.status === 'failed' ? (
          <View style={styles.card}>
            <StatusPill label="Mint failed" tone="danger" />
            <Text style={styles.title}>Mint needs attention</Text>
            <Text style={styles.body}>
              {claim.error || 'The transaction failed on Sepolia. Ask the organizer to retry this claim.'}
            </Text>
            <KairoButton label="Check again ↻" variant="light" onPress={fetchStatus} />
          </View>
        ) : (
          <View style={styles.card}>
            <StatusPill
              label={claim?.status === 'submitted' ? 'Confirming on-chain' : 'Queued'}
              tone="warning"
            />
            <Text style={styles.title}>Minting your POAP…</Text>
            <Text style={styles.body}>
              The Kairo relayer is sponsoring gas and confirming your transaction on Sepolia. This screen
              updates automatically.
            </Text>
            {error ? (
              <ErrorBanner message={error} onRetry={fetchStatus} />
            ) : (
              <LoadingBlock label="Waiting for confirmation…" />
            )}
            <KairoButton label="Refresh status" variant="light" onPress={fetchStatus} />
          </View>
        )}
      </ScrollView>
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
  content: { padding: SPACING.lg, gap: SPACING.md },
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: SPACING.md,
  },
  title: { fontFamily: FONTS.headingBold, fontSize: 28, letterSpacing: -0.8, color: COLORS.ink },
  artWrap: { alignItems: 'center', justifyContent: 'center', minHeight: 218 },
  halo: {
    position: 'absolute',
    width: 208,
    height: 208,
    borderRadius: 104,
    backgroundColor: COLORS.lavender,
    borderWidth: 10,
    borderColor: COLORS.bg,
  },
  receipt: { alignItems: 'center', gap: SPACING.sm, paddingBottom: SPACING.md },
  eventTitle: { fontFamily: FONTS.headingSemi, fontSize: 20, color: COLORS.ink },
  body: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.muted },
});
