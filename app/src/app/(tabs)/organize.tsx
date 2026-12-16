import {Pressable} from '../../components/Motion';
import React, { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { DoodleSvg } from '../../components/KairoArt';
import { EmptyState, ErrorBanner, KairoButton, LoadingBlock, StatusPill } from '../../components/KairoUI';
import { KairoHeader, WalletSheet } from '../../components/WalletSheet';
import { kairoApi } from '../../lib/api';
import { useKairo } from '../../lib/kairo-context';
import { eventState, formatDate, groupCollection } from '../../lib/student-model';
import type { KairoEvent, PublicationRow } from '../../lib/types';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function OrganizeScreen() {
  const { session, showToast, refreshAll } = useKairo();
  const [events, setEvents] = useState<KairoEvent[]>([]);
  const [publications, setPublications] = useState<PublicationRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [walletSheetOpen, setWalletSheetOpen] = useState(false);

  const loadWorkspace = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const res = await kairoApi.getOrganizerEvents(0);
      setEvents(res.events);
      setPublications(res.publications.filter(p => p.status !== 'live'));
    } catch (err: any) {
      setError(err?.message || 'Could not load your organizer events.');
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadWorkspace();
    }, 0);
    return () => clearTimeout(t);
  }, [loadWorkspace]);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadWorkspace();
    setRefreshing(false);
  };

  const handleResumePublication = async (pub: PublicationRow) => {
    try {
      if (pub.status === 'failed') {
        const { id, title, description, club, category, venue, campus, approximateAttendees, eventStartsAt, eventEndsAt, mintStartsAt, mintEndsAt, roleArtwork } = pub.details;
        await kairoApi.publishEvent({
          id, title, description, club, category, venue, campus, approximateAttendees, eventStartsAt, eventEndsAt, mintStartsAt, mintEndsAt, roleArtwork,
        });
      }
      const progress = await kairoApi.getPublication(pub.id);
      if (progress.status === 'live') {
        showToast('Event published! Awaiting approval.');
        await Promise.all([loadWorkspace(), refreshAll()]);
      } else if (progress.status === 'failed') {
        showToast(progress.error || 'Publishing failed. Check your setup.');
      } else {
        showToast('Badges are still confirming on Sepolia.');
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not check publication.');
    }
  };

  const [filter, setFilter] = useState<'All' | 'Live' | 'Pending'>('All');
  const groups = groupCollection(events.filter(e => filter === 'All' || (filter === 'Pending'
    ? e.approval === 'pending' : e.approval === 'approved' && !e.paused && e.listed && eventState(e) === 'Happening now')));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KairoHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.ink} />}
      >
        <View style={styles.headRow}>
          <View style={styles.headCopy}>
            <Text style={styles.eyebrow}>ORGANIZER STUDIO</Text>
            <Text style={styles.title}>Your events.{'\n'}Your people.</Text>
          </View>
          <DoodleSvg kind="flower" size={44} />
        </View>

        <View style={styles.navChips}>
          {session ? (
            <KairoButton
              label="Create an event ↗"
              variant="dark"
              onPress={() => router.push('/create')}
              style={styles.createBtn}
            />
          ) : null}
          {session?.admin ? (
            <KairoButton
              label="Super Admin Panel"
              variant="accent"
              onPress={() => router.push('/admin')}
            />
          ) : null}
          <Pressable style={styles.guideChip} onPress={() => router.push('/about?tab=guide')}>
            <Text style={styles.guideChipText}>Organizer guide ↗</Text>
          </Pressable>
        </View>

        {!session ? (
          <View style={styles.signInBox}>
            <DoodleSvg kind="planet" size={56} />
            <Text style={styles.signInTitle}>Your next event starts here.</Text>
            <Text style={styles.signInBody}>
              Connect your wallet with MetaMask or Privy to create events, generate badges, and run live QR & NFC attendance sessions.
            </Text>
            <KairoButton label="Draft an event" variant="accent" onPress={() => router.push('/create')} />
            <KairoButton label="Connect wallet"  variant="dark" onPress={() => setWalletSheetOpen(true)} />
          </View>
        ) : error ? (
          <ErrorBanner message={error} onRetry={loadWorkspace} />
        ) : loading && !events.length ? (
          <LoadingBlock label="Loading your organizer workspace…" />
        ) : (
          <>
            {publications.map(pub => (
              <View key={pub.id} style={styles.pubCard}>
                <StatusPill
                  label={pub.status === 'failed' ? 'Needs attention' : 'Publishing on Sepolia'}
                  tone={pub.status === 'failed' ? 'danger' : 'warning'}
                />
                <Text style={styles.pubTitle}>{pub.details.title}</Text>
                <Text style={styles.pubBody}>
                  {pub.status === 'failed'
                    ? pub.error || 'Your event is saved. Retry publishing when ready.'
                    : 'The relayer is creating your badges on Sepolia. You can check progress anytime.'}
                </Text>
                <KairoButton
                  label={pub.status === 'failed' ? 'Retry publishing' : 'Check progress'}
                  variant="light"
                  onPress={() => handleResumePublication(pub)}
                />
              </View>
            ))}

            <View style={styles.navChips}>
              {(['All', 'Live', 'Pending'] as const).map(key =>
                <KairoButton key={key} label={key} onPress={() => setFilter(key)} variant={key === filter ? 'dark' : 'light'} />)}
            </View>
            {!groups.length && filter !== 'All' ? <EmptyState title="No matches" message="Choose another event filter." actionLabel="Show all" onAction={() => setFilter('All')} /> : groups.length ? (
              <View style={styles.list}>
                {groups.map(({ event, badges }) => {
                  const statusLabel = event.deleted
                    ? 'Deleted'
                    : event.approval === 'pending'
                    ? 'Awaiting approval'
                    : !event.listed
                    ? 'Rejected'
                    : event.paused
                    ? 'Paused'
                    : eventState(event) === 'Happening now'
                    ? 'Live'
                    : eventState(event);
                  const tone =
                    event.deleted || !event.listed
                      ? 'danger'
                      : event.paused || event.approval === 'pending'
                      ? 'warning'
                      : 'success';

                  return (
                    <View key={event.id} style={styles.eventCard}>
                      <View style={styles.cardTop}>
                        <Text style={styles.cardDate}>{formatDate(event.startsAt)}</Text>
                        <StatusPill label={statusLabel} tone={tone} />
                      </View>
                      <Text style={styles.cardTitle}>{event.title}</Text>
                      <Text style={styles.cardVenue}>{event.venue}</Text>
                      <View style={styles.rolesWrap}>
                        {badges.map(b => (
                          <View key={b.id} style={styles.roleChip}>
                            <Text style={styles.roleChipText}>{b.roles[0]}</Text>
                          </View>
                        ))}
                      </View>
                      <View style={styles.cardActions}>
                        <KairoButton
                          label="Manage · QR & NFC ↗"
                          variant="dark"
                          onPress={() => router.push(`/manage/${event.id}`)}
                          style={{ flex: 1 }}
                        />
                        {event.listed ? (
                          <KairoButton
                            label="View"
                            variant="light"
                            onPress={() => router.push(`/event/${event.id}`)}
                          />
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : !publications.length ? (
              <EmptyState
                title="Your first event starts here"
                message="Add your event, design a badge for each role, and publish with sponsored gas."
                actionLabel="Create your first event ↗"
                onAction={() => router.push('/create')}
              />
            ) : null}
          </>
        )}
      </ScrollView>
      <WalletSheet visible={walletSheetOpen} onClose={() => setWalletSheetOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: 32, gap: SPACING.md },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headCopy: { gap: 4 },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.4, color: COLORS.muted },
  title: { fontFamily: FONTS.headingBold, fontSize: 32, lineHeight: 35, letterSpacing: -1.2, color: COLORS.ink },
  navChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  createBtn: { minWidth: 160 },
  guideChip: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  guideChipText: { fontFamily: FONTS.bodySemi, fontSize: 13, color: COLORS.ink },
  signInBox: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: SPACING.md,
    marginTop: SPACING.md,
  },
  signInTitle: { fontFamily: FONTS.headingBold, fontSize: 22, color: COLORS.ink, textAlign: 'center' },
  signInBody: { fontFamily: FONTS.body, fontSize: 14, lineHeight: 20, color: COLORS.muted, textAlign: 'center' },
  pubCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.lineStrong,
    gap: 8,
  },
  pubTitle: { fontFamily: FONTS.headingBold, fontSize: 18, color: COLORS.ink },
  pubBody: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted, lineHeight: 19 },
  list: { gap: SPACING.md },
  eventCard: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    gap: 8,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardDate: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.muted },
  cardTitle: { fontFamily: FONTS.headingBold, fontSize: 20, color: COLORS.ink },
  cardVenue: { fontFamily: FONTS.body, fontSize: 13, color: COLORS.muted },
  rolesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  roleChip: {
    backgroundColor: COLORS.bg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  roleChipText: { fontFamily: FONTS.bodySemi, fontSize: 11, color: COLORS.ink },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
});
