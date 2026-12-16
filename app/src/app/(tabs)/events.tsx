import { Deck } from '../../components/Deck';
import { Pressable } from '../../components/Motion';
import { EventRow } from '../../components/EventCard';
import { ui } from '../../components/Collection';
import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, ErrorBanner, LoadingBlock } from '../../components/KairoUI';
import { KairoHeader } from '../../components/WalletSheet';
import { useKairo } from '../../lib/kairo-context';
import { eventState, matchesEvent } from '../../lib/student-model';
import { COLORS, FONTS, RADIUS, SPACING } from '../../theme/tokens';

export default function EventsScreen() {
  const { events, config, loadingInitial, apiError, refreshAll } = useKairo();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All events');
  const [period, setPeriod] = useState<'active' | 'past' | 'all'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const categories = useMemo(
    () => [
      'All events',
      ...(config?.categories || ['Technology', 'Arts', 'Community', 'Hackathon', 'Workshop']),
    ],
    [config],
  );

  const filtered = useMemo(() => {
    return events.filter((event) => {
      if (!matchesEvent(event, { search, category, period: 'all' })) return false;
      const st = eventState(event);
      if (period === 'active') return st !== 'Past event';
      if (period === 'past') return st === 'Past event';
      return true;
    });
  }, [events, search, category, period]);

  const onRefresh = async () => {
    setRefreshing(true);
    await refreshAll();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KairoHeader />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.ink} />
        }
      >
        <View style={ui.row}>
          <Text style={[ui.title, { flex: 1 }]}>Events</Text>
          {!apiError && !loadingInitial && <Deck items={filtered} />}
        </View>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search event, campus, club, or organizer…"
          placeholderTextColor={COLORS.muted}
          style={styles.searchInput}
          accessibilityLabel="Search events"
        />

        <View style={styles.periodRow}>
          {[
            ['all', 'All'],
            ['active', 'Live or next'],
            ['past', 'Past'],
          ].map(([key, label]) => {
            const active = period === key;
            return (
              <Pressable
                key={key}
                onPress={() => setPeriod(key as any)}
                style={[styles.periodTab, active && styles.periodTabActive]}
              >
                <Text style={[styles.periodText, active && styles.periodTextActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catRow}>
          {categories.map((cat) => {
            const active = category === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setCategory(cat)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>{cat}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.countText} accessibilityLiveRegion="polite">
          {filtered.length} {filtered.length === 1 ? 'event' : 'events'} found
        </Text>

        {apiError ? (
          <ErrorBanner message={apiError} onRetry={refreshAll} />
        ) : loadingInitial ? (
          <LoadingBlock label="Loading events…" />
        ) : filtered.length ? (
          <View style={styles.list}>
            {filtered.map((event) => (
              <EventRow key={event.id} event={event} />
            ))}{' '}
          </View>
        ) : (
          <EmptyState
            title="No matching events"
            message="Try clearing your search or choosing another category."
            actionLabel="Reset filters"
            onAction={() => {
              setSearch('');
              setCategory('All events');
              setPeriod('all');
            }}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  scroll: { flex: 1 },
  content: { padding: SPACING.lg, paddingBottom: 32, gap: SPACING.md },
  eyebrow: { fontFamily: FONTS.bodySemi, fontSize: 10, letterSpacing: 1.4, color: COLORS.muted },
  searchInput: {
    backgroundColor: COLORS.paper,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.body,
    fontSize: 15,
    color: COLORS.ink,
  },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.sm,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  periodTab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 6 },
  periodTabActive: { backgroundColor: COLORS.ink },
  periodText: { fontFamily: FONTS.bodySemi, fontSize: 12, color: COLORS.ink },
  periodTextActive: { color: COLORS.paper },
  catRow: { gap: 8, paddingVertical: 2 },
  catChip: {
    paddingHorizontal: 14,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.paper,
  },
  catChipActive: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  catText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.ink },
  catTextActive: { color: COLORS.paper },
  countText: { fontFamily: FONTS.bodyMedium, fontSize: 12, color: COLORS.muted },
  list: { gap: 2 },
});
