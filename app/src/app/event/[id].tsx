import {Pressable,Reveal} from '../../components/Motion';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { EventArtwork } from '../../components/EventCard';
import { EmptyState, ErrorBanner, KairoButton, LoadingBlock, StatusPill } from '../../components/KairoUI';
import { WalletSheet } from '../../components/WalletSheet';
import { kairoApi } from '../../lib/api';
import { useKairo } from '../../lib/kairo-context';
import { eventState, formatDate, formatTime } from '../../lib/student-model';
import type { KairoEvent, PoapRequestRow } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function EventDetailScreen() {
  const { id, qr: qrParam, nfc: nfcParam } = useLocalSearchParams<{ id: string; qr?: string; nfc?: string }>();
  const eventId = Number(id);
  const { events, session, showToast } = useKairo();

  const [event, setEvent] = useState<KairoEvent | null>(() => events.find(e => e.id === eventId) || null);
  const [loading, setLoading] = useState(!event);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [myRequest, setMyRequest] = useState<PoapRequestRow | null>(null);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 15000);
    return () => clearInterval(t);
  }, []);

  const loadEvent = useCallback(async () => {
    if (!Number.isFinite(eventId) || eventId <= 0) {
      setError('Invalid event ID.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await kairoApi.getEvent(eventId);
      setEvent(data);
    } catch (err: any) {
      setError(err?.message || 'Event unavailable.');
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    let active = true;
    if (!Number.isFinite(eventId) || eventId <= 0) return;
    kairoApi
      .getEvent(eventId)
      .then(data => {
        if (active) setEvent(data);
      })
      .catch(err => {
        if (active) setError(err?.message || 'Event unavailable.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  useEffect(() => {
    let active = true;
    if (!session || !Number.isFinite(eventId)) return;
    kairoApi
      .getEventRequests(eventId, 0, true)
      .then(res => {
        if (active) setMyRequest(res.rows[0] || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session, eventId]);

  const siblingRoles = useMemo(() => {
    if (!event?.groupId) return [];
    return events.filter(item => item.groupId === event.groupId);
  }, [events, event]);

  const isOwnerOrAdmin = Boolean(
    session && event && (session.admin || event.organizer.toLowerCase() === session.wallet.toLowerCase())
  );

  const mintEnded = Boolean(event?.mintEndsAt && nowSec > event.mintEndsAt);
  const mintNotStarted = Boolean(event?.mintStartsAt && nowSec < event.mintStartsAt);

  const handleClaim = async (payload: { publicLink?: boolean; qr?: string; nfcChallenge?: string }) => {
    if (!event) return;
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
      const res = await kairoApi.claimEvent(event.id, { permanentConsent: true, ...payload });
      router.replace(`/claim/${res.ticket}?eventId=${event.id}`);
    } catch (err: any) {
      showToast(err?.message || 'Could not queue mint.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestPoap = async () => {
    if (!event) return;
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
      const req = await kairoApi.requestPoap(event.id);
      setMyRequest(req);
      showToast('POAP request submitted for super-admin review.');
    } catch (err: any) {
      showToast(err?.message || 'Could not submit request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityRole="button">
          <Text style={styles.backText}>← Back</Text>
        </Pressable>
        {isOwnerOrAdmin && event ? (
          <Pressable onPress={() => router.push(`/manage/${event.id}`)} style={styles.manageChip}>
            <Text style={styles.manageChipText}>Organizer Controls ↗</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <LoadingBlock label="Loading event details…" />
        ) : error || !event ? (
          <ErrorBanner message={error || 'Event unavailable'} onRetry={loadEvent} />
        ) : (
          <>
            <View style={styles.artStage}>
              <Reveal art><EventArtwork uri={event.image} size={190} /></Reveal>
            </View>

            <View style={styles.pillRow}>
              <StatusPill label={eventState(event)} tone={event.paused ? 'warning' : 'accent'} />
              <StatusPill label={(event.roles || ['Attendee'])[0]} tone="neutral" />
              {event.verified ? <StatusPill label="Verified event" tone="success" /> : null}
            </View>

            <Text style={styles.clubText}>
              {event.club.toUpperCase()} · {event.category.toUpperCase()}
            </Text>
            <Text style={styles.title}>{event.title}</Text>
            <Text style={styles.description}>{event.description}</Text>

            {siblingRoles.length > 1 ? (
              <View style={styles.rolesSection}>
                <Text style={styles.metaLabel}>ROLES IN THIS EVENT</Text>
                <View style={styles.pillRow}>
                  {siblingRoles.map(roleEv => (
                    <Pressable
                      key={roleEv.id}
                      onPress={() => router.replace(`/event/${roleEv.id}`)}
                      style={[styles.roleChip, roleEv.id === event.id && styles.roleChipActive]}
                    >
                      <Text style={[styles.roleChipText, roleEv.id === event.id && styles.roleChipTextActive]}>
                        {roleEv.roles[0]}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.metaCard}>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>VENUE</Text>
                <Text style={styles.metaVal}>{event.venue}{event.campus ? ` · ${event.campus}` : ''}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>EVENT SCHEDULE</Text>
                <Text style={styles.metaVal}>
                  {formatDate(event.startsAt)} {formatTime(event.startsAt)} – {formatDate(event.endsAt)} {formatTime(event.endsAt)}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>MINT WINDOW</Text>
                <Text style={styles.metaVal}>
                  {formatDate(event.mintStartsAt)} {formatTime(event.mintStartsAt)} – {formatDate(event.mintEndsAt)} {formatTime(event.mintEndsAt)}
                </Text>
              </View>
            </View>

            {mintEnded ? (
              <EmptyState
                title="Minting has closed"
                message="Existing POAPs remain in their owners’ galleries."
                actionLabel="View my gallery"
                onAction={() => router.push('/(tabs)/gallery')}
              />
            ) : event.approval === 'pending' ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>Awaiting super-admin approval before minting opens.</Text>
              </View>
            ) : (
              <View style={styles.claimCard}>
                <Text style={styles.claimHeading}>Claim your POAP</Text>
                <Text style={styles.claimSub}>
                  One permanent, soulbound POAP per wallet and role on Sepolia. Gas is sponsored by Kairo.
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

                {!session ? (
                  <KairoButton
                    label="Connect wallet to claim ↗"
                    variant="dark"
                    onPress={() => setWalletSheetOpen(true)}
                  />
                ) : (
                  <View style={styles.claimActions}>
                    {qrParam ? (
                      <KairoButton
                        label="Complete Rotating QR Mint ↗"
                        variant="accent"
                        loading={submitting}
                        disabled={event.paused || mintNotStarted}
                        onPress={() => handleClaim({ qr: qrParam })}
                      />
                    ) : null}

                    {nfcParam ? (
                      <KairoButton
                        label="Complete NFC Mint ↗"
                        variant="accent"
                        loading={submitting}
                        disabled={event.paused || mintNotStarted}
                        onPress={() => handleClaim({ nfcChallenge: nfcParam })}
                      />
                    ) : null}

                    <KairoButton
                      label="⊞ Scan Rotating QR to Mint"
                      variant="dark"
                      disabled={event.paused || mintNotStarted}
                      onPress={() => router.push(`/scan-qr?eventId=${event.id}`)}
                    />
                    <KairoButton
                      label="◉ Tap NFC Tag to Mint"
                      variant="light"
                      disabled={event.paused || mintNotStarted}
                      onPress={() => router.push(`/scan-nfc?eventId=${event.id}`)}
                    />
                    <KairoButton
                      label="Mint via Public Event Link ↗"
                      variant="light"
                      loading={submitting}
                      disabled={event.paused || mintNotStarted}
                      onPress={() => handleClaim({ publicLink: true })}
                    />

                    {myRequest ? (
                      <View style={styles.requestStatus}>
                        <Text style={styles.requestText}>
                          Admin Review Request: {myRequest.status}
                          {myRequest.mint_status ? ` · ${myRequest.mint_status}` : ''}
                        </Text>
                      </View>
                    ) : (
                      <KairoButton
                        label="Request POAP for Admin Review"
                        variant="outline"
                        loading={submitting}
                        disabled={event.paused}
                        onPress={handleRequestPoap}
                      />
                    )}
                  </View>
                )}
              </View>
            )}
          </>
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
  backBtn: { paddingVertical: 6, paddingRight: 12 },
  backText: { fontFamily: FONTS.bodySemi, fontSize: 15, color: COLORS.ink },
  manageChip: {
    backgroundColor: COLORS.accent,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.ink,
  },
  manageChipText: { fontFamily: FONTS.bodyBold, fontSize: 12, color: COLORS.ink },
  content: { padding: SPACING.lg, paddingBottom: 40, gap: SPACING.md },
  artStage: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    paddingVertical: SPACING.xxl,
    alignItems: 'center',
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  clubText: { fontFamily: FONTS.bodySemi, fontSize: 11, letterSpacing: 1.2, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 30, letterSpacing: -1, color: COLORS.ink },
  description: { fontFamily: FONTS.body, fontSize: 15, lineHeight: 22, color: COLORS.ink },
  rolesSection: { gap: 8 },
  roleChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  roleChipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  roleChipText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.ink },
  roleChipTextActive: { color: COLORS.paper },
  metaCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 12,
  },
  metaItem: { gap: 2 },
  metaLabel: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.1, color: COLORS.muted },
  metaVal: { fontFamily: FONTS.bodyMedium, fontSize: 14, color: COLORS.ink },
  noticeBox: {
    backgroundColor: COLORS.warningBg,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
  },
  noticeText: { fontFamily: FONTS.bodyMedium, fontSize: 14, color: COLORS.warning },
  claimCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: SPACING.md,
  },
  claimHeading: { fontFamily: FONTS.headingBold, fontSize: 22, color: COLORS.ink },
  claimSub: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.muted },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
  },
  consentText: { flex: 1, fontFamily: FONTS.bodyMedium, fontSize: 13, color: COLORS.ink },
  claimActions: { gap: 10 },
  requestStatus: {
    backgroundColor: COLORS.bg,
    padding: SPACING.md,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  requestText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.ink },
});
