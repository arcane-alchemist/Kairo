import { starredItems } from '../../lib/memory';
import { MemoryShuffle } from '../../components/MemoryShuffle';
import { Pressable, Reveal } from '../../components/Motion';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { CollectionState, openBadge, ui, useCollection } from '../../components/Collection';
import { EventArtwork, EventRow } from '../../components/EventCard';
import { KairoHeader, WalletSheet } from '../../components/WalletSheet';
import { useKairo } from '../../lib/kairo-context';
import { filterCollection, eventState, shortAddress } from '../../lib/student-model';
import { COLORS as c } from '../../theme/tokens';

export default function Home() {
  const { wallet, data, loading, reload, stars } = useCollection();
  const { session, events, refreshAll, apiError } = useKairo();
  const [open, setOpen] = useState(false);
  const size = Math.min(120, Math.floor((useWindowDimensions().width - 104) / 3));
  const [recentFor, setRecentFor] = useState('');
  const favorites = starredItems(data?.items || [], stars.keys);
  const pinned = favorites.length > 0 && recentFor !== wallet;
  const recent = filterCollection(data?.items || [], {}).slice(0, 3);
  const available = events
    .filter((e) => eventState(e) !== 'Past event')
    .sort((a, b) => a.startsAt - b.startsAt);
  return (
    <SafeAreaView edges={['top']} style={ui.screen}>
      <KairoHeader />
      <ScrollView
        contentContainerStyle={ui.page}
        refreshControl={
          <RefreshControl
            refreshing={!!data && loading}
            onRefresh={() => {
              reload();
              void refreshAll();
            }}
          />
        }
      >
        <View style={{ gap: 4 }}>
          <Text style={ui.title}>{session ? 'Welcome back' : 'Public collection'}</Text>
          <Text style={ui.meta}>
            {shortAddress(wallet)} · {session ? 'Signed in' : 'Watch only'}
          </Text>
        </View>
        <View style={[ui.panel, { backgroundColor: c.lavender }]}>
          <View style={ui.row}>
            <Text style={[ui.subtitle, { flex: 1 }]}>
              {data ? data.total + (data.total === 1 ? ' POAP' : ' POAPs') : 'Collection'}
            </Text>
            <Pressable accessibilityRole="button" style={ui.link} onPress={() => router.navigate('/gallery')}>
              <Text style={ui.action}>View gallery</Text>
            </Pressable>
          </View>
          <CollectionState />
          {!!recent.length && (
            <Reveal>
              {favorites.length ? (
                <View style={ui.row}>
                  <Text style={ui.label}>{pinned ? '★ Starred' : 'Recent'}</Text>
                  <Pressable
                    style={ui.link}
                    accessibilityRole="button"
                    onPress={() => setRecentFor(pinned ? wallet : '')}
                  >
                    <Text style={ui.action}>{pinned ? 'Show recent' : 'Show starred'}</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={ui.meta}>Recently collected</Text>
              )}
              <View style={[ui.row, { marginTop: 10 }]}>
                {(pinned ? favorites.slice(0, 3) : recent).map((item) => (
                  <Pressable
                    key={item.contractAddress + ':' + item.tokenId}
                    accessibilityRole="button"
                    accessibilityLabel={item.title}
                    onPress={() => openBadge(item, wallet)}
                  >
                    <EventArtwork uri={item.image} size={size} />
                  </Pressable>
                ))}
              </View>
            </Reveal>
          )}
          {!!data?.pending && <Text style={ui.body}>{data.pending} pending</Text>}
        </View>
        <Pressable
          accessibilityRole="button"
          style={[
            ui.link,
            {
              backgroundColor: c.highlight,
              borderWidth: 1,
              borderBottomWidth: 4,
              borderColor: c.ink,
              borderRadius: 28,
              minHeight: 52,
            },
          ]}
          onPress={() => (session ? router.navigate('/mint') : setOpen(true))}
        >
          <Text style={[ui.label, { color: c.ink }]}>{session ? 'Mint a POAP' : 'Sign in to mint'}</Text>
        </Pressable>
        {!!data?.items.length && <MemoryShuffle key={wallet} items={data.items} wallet={wallet} />}
        <View>
          <View style={ui.row}>
            <Text style={[ui.subtitle, { flex: 1 }]}>Discover events</Text>
            <Pressable accessibilityRole="button" style={ui.link} onPress={() => router.navigate('/events')}>
              <Text style={ui.action}>See all</Text>
            </Pressable>
          </View>
          {apiError ? (
            <Pressable onPress={refreshAll}>
              <Text style={ui.error}>{apiError} Tap to retry.</Text>
            </Pressable>
          ) : (
            !available.length && <Text style={ui.body}>No upcoming events. Explore past drops.</Text>
          )}
          {(available.length ? available : events).slice(0, 3).map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </View>
      </ScrollView>
      <WalletSheet visible={open} onClose={() => setOpen(false)} />
    </SafeAreaView>
  );
}
