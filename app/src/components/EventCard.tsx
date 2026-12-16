import { Pressable } from './Motion';
import { ui } from './Collection';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SvgUri } from 'react-native-svg';
import { eventState, formatDate } from '../lib/student-model';
import type { KairoEvent } from '../lib/types';
import { CARD_PALETTES, COLORS, FONTS, RADIUS, SPACING } from '../theme/tokens';
import { StatusPill } from './KairoUI';

export function EventArtwork({ uri, size = 140 }: { uri?: string | null; size?: number }) {
  if (!uri) {
    return (
      <View style={[styles.missingArt, { width: size, height: size }]}>
        <Text style={styles.missingSpark}>✧</Text>
        <Text style={styles.missingText}>No artwork</Text>
      </View>
    );
  }
  if (uri.toLowerCase().endsWith('.svg')) {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
        <SvgUri uri={uri} width={size} height={size} />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      resizeMode="cover"
    />
  );
}

export function EventCard({ event, index = 0 }: { event: KairoEvent; index?: number }) {
  const bg = CARD_PALETTES[index % CARD_PALETTES.length];
  const state = eventState(event);
  const tone = event.paused
    ? 'warning'
    : state === 'Happening now'
      ? 'accent'
      : state === 'Upcoming'
        ? 'success'
        : 'neutral';

  return (
    <Pressable
      onPress={() => router.push(`/event/${event.id}`)}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${event.club}, ${state}`}
    >
      <View style={[styles.artBox, { backgroundColor: bg }]}>
        <Text style={styles.cardNum}>#{String(event.id).padStart(2, '0')}</Text>
        <View style={styles.statusWrap}>
          <StatusPill label={event.paused ? 'Paused' : state} tone={tone} />
        </View>
        <EventArtwork uri={event.image} size={136} />
      </View>

      <View style={styles.body}>
        <Text style={styles.clubLine} numberOfLines={1}>
          {event.club.toUpperCase()} · {event.category.toUpperCase()}
        </Text>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        <View style={styles.metaRow}>
          <Text style={styles.metaText} numberOfLines={1}>
            {formatDate(event.startsAt)} · {event.venue}
          </Text>
        </View>
        <View style={styles.footer}>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{(event.roles || ['Attendee'])[0]}</Text>
          </View>
          {event.verified ? <StatusPill label="Verified" tone="success" /> : null}
          <Text style={styles.arrow}>View ↗</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.paper,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.line,
    overflow: 'hidden',
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  artBox: {
    height: 178,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  cardNum: {
    position: 'absolute',
    top: 12,
    left: 14,
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    letterSpacing: 1,
    color: COLORS.ink,
  },
  statusWrap: {
    position: 'absolute',
    top: 10,
    right: 12,
  },
  missingArt: {
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.paper,
  },
  missingSpark: {
    fontSize: 22,
    color: COLORS.ink,
  },
  missingText: {
    fontFamily: FONTS.body,
    fontSize: 11,
    color: COLORS.muted,
  },
  body: {
    padding: SPACING.lg,
    gap: 6,
  },
  clubLine: {
    fontFamily: FONTS.bodySemi,
    fontSize: 10,
    letterSpacing: 1.1,
    color: COLORS.muted,
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: 20,
    letterSpacing: -0.5,
    color: COLORS.ink,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaText: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.muted,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  roleBadge: {
    backgroundColor: COLORS.bg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  roleText: {
    fontFamily: FONTS.bodySemi,
    fontSize: 11,
    color: COLORS.ink,
  },
  arrow: {
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
    color: COLORS.ink,
    marginLeft: 'auto',
  },
});

export function EventRow({ event }: { event: KairoEvent }) {
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        ui.row,
        {
          paddingVertical: 12,
          borderBottomColor: COLORS.line,
          borderBottomWidth: 0.5,
          opacity: pressed ? 0.6 : 1,
        },
      ]}
      onPress={() => router.push(`/event/${event.id}`)}
    >
      <EventArtwork uri={event.image} size={66} />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={ui.label} numberOfLines={2}>
          {event.title}
        </Text>
        <Text style={ui.meta} numberOfLines={1}>
          {event.club}
        </Text>
        <Text style={ui.meta}>
          {formatDate(event.startsAt)} · {eventState(event)}
        </Text>
      </View>
    </Pressable>
  );
}
