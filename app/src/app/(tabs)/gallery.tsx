import { Deck } from '../../components/Deck';
import { Star } from '../../components/Stars';
import { badgeKey } from '../../lib/memory';
import { Pressable } from '../../components/Motion';
import { useState } from 'react';
import { FlatList, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KairoHeader } from '../../components/WalletSheet';
import { CollectionState, openBadge, ui, useCollection } from '../../components/Collection';
import { EventArtwork } from '../../components/EventCard';
import { COLORS as c } from '../../theme/tokens';
import { filterCollection } from '../../lib/student-model';

export default function Gallery() {
  const { data, loading, reload, wallet, stars, error } = useCollection();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [verified, setVerified] = useState(false);
  const [starWallet, setStarWallet] = useState('');
  const starred = starWallet === wallet;
  const width = useWindowDimensions().width;
  const columns = width >= 660 ? 4 : 2;
  const size = Math.min(200, Math.floor((width - 40) / columns) - 32);
  const filtered = filterCollection(data?.items || [], { search: search.trim(), sort }).filter(
    (t) => (!verified || t.attendanceVerified) && (!starred || stars.keys.includes(badgeKey(t))),
  );
  return (
    <SafeAreaView edges={['top']} style={ui.screen}>
      <KairoHeader />
      <FlatList
        key={columns}
        numColumns={columns}
        data={filtered}
        contentContainerStyle={ui.page}
        keyboardShouldPersistTaps="handled"
        refreshing={!!data && loading}
        onRefresh={reload}
        keyExtractor={badgeKey}
        ListHeaderComponent={
          <View style={{ gap: 14 }}>
            <View style={ui.row}>
              <Text style={[ui.title, { flex: 1 }]} adjustsFontSizeToFit numberOfLines={1}>
                Gallery
              </Text>
              {(stars.keys.length > 0 || starred) && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: starred }}
                  accessibilityLabel="Show only starred POAPs"
                  style={[
                    ui.link,
                    {
                      backgroundColor: starred ? c.highlight : c.lavender,
                      borderRadius: 24,
                      minWidth: 48,
                      paddingHorizontal: 10,
                    },
                  ]}
                  onPress={() => setStarWallet(starred ? '' : wallet)}
                >
                  <Text style={ui.label}>★ {stars.keys.length}</Text>
                </Pressable>
              )}
              {(!data?.nextCursor || !!error) && <Deck key={wallet} items={filtered} wallet={wallet} />}
            </View>
            <TextInput
              style={ui.input}
              placeholderTextColor={c.muted}
              placeholder="Search events, roles or token IDs"
              accessibilityLabel="Search POAPs"
              value={search}
              onChangeText={setSearch}
            />
            <View style={[ui.row, { gap: 4, flexWrap: 'wrap' }]}>
              {['newest', 'oldest', 'name', 'verified'].map((key) => {
                const selected = key === 'verified' ? verified : key === sort;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={[
                      ui.link,
                      {
                        paddingHorizontal: 11,
                        borderRadius: 16,
                        backgroundColor: selected ? c.ink : c.lavender,
                      },
                    ]}
                    onPress={() => (key === 'verified' ? setVerified(!verified) : setSort(key))}
                  >
                    <Text style={[ui.meta, { color: selected ? c.paper : c.ink }]}>
                      {key === 'name' ? 'A–Z' : key[0].toUpperCase() + key.slice(1)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <CollectionState />
          </View>
        }
        ListEmptyComponent={
          data?.items.length ? (
            <Pressable
              style={ui.link}
              onPress={() => {
                setSearch('');
                setVerified(false);
                setStarWallet('');
              }}
            >
              <Text style={ui.action}>No matches. Clear filters</Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={{ width: (100 / columns + '%') as `${number}%` }}>
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => ({
                alignItems: 'center',
                paddingVertical: 10,
                gap: 5,
                opacity: pressed ? 0.65 : 1,
              })}
              onPress={() => openBadge(item, wallet)}
            >
              <EventArtwork uri={item.image} size={size} />
              <Text
                numberOfLines={2}
                style={[ui.label, { textAlign: 'center', paddingHorizontal: 6, marginTop: 6 }]}
              >
                {item.title}
              </Text>
              <Text style={ui.meta}>
                {item.role} · #{item.tokenId}
              </Text>
            </Pressable>
            {stars.ready && (
              <View
                style={{ position: 'absolute', right: 0, top: 0, backgroundColor: c.paper, borderRadius: 24 }}
              >
                <Star
                  title={item.title}
                  selected={stars.keys.includes(badgeKey(item))}
                  toggle={() => void stars.toggle(badgeKey(item))}
                />
              </View>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}
