import { useRef, useState } from 'react';
import {
  FlatList,
  ScrollView,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import type { KairoEvent, CollectibleItem } from '../lib/types';
import { eventState, formatDate } from '../lib/student-model';
import { badgeKey } from '../lib/memory';
import { EventArtwork } from './EventCard';
import { openBadge, ui } from './Collection';
import { Pressable } from './Motion';
import { COLORS as c, CARD_PALETTES } from '../theme/tokens';

type Card = KairoEvent | CollectibleItem;
type Source = { items: CollectibleItem[]; wallet: string } | { items: KairoEvent[]; wallet?: never };

export function Deck(source: Source) {
  const [cards, setCards] = useState<Card[] | null>(null);
  if (!source.items.length) return null;
  const close = () => setCards(null);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Browse as a deck"
        style={s.launch}
        onPress={() => {
          Keyboard.dismiss();
          setCards(source.items);
        }}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">
          <Path
            d="M5 19L2 6l10-3 1 3M8 6h13v16H8z"
            stroke={c.ink}
            fill="none"
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
          <Path fill={c.ink} d="M14.5 9Q15 13.5 19 14Q15 14.5 14.5 19Q14 14.5 10 14Q14 13.5 14.5 9" />
        </Svg>
        <Text style={ui.label}>Deck</Text>
      </Pressable>
      {cards && (
        <Viewer
          cards={cards}
          close={close}
          open={(item) => {
            close();
            if ('tokenId' in item) {
              if (source.wallet) openBadge(item, source.wallet);
            } else router.push(`/event/${item.id}`);
          }}
        />
      )}
    </>
  );
}

function Viewer({ cards, close, open }: { cards: Card[]; close: () => void; open: (item: Card) => void }) {
  const [index, setIndex] = useState(0);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const { fontScale } = useWindowDimensions();
  const still = useReducedMotion();
  const list = useRef<FlatList<Card>>(null);
  const offset = useSharedValue(0);
  const scroll = useAnimatedScrollHandler((e) => {
    offset.set(e.contentOffset.x);
  });
  const { width, height } = area;
  const size = Math.max(54, Math.min(284, width - 98, height - 108 - 148 * Math.min(fontScale, 1.5)));
  function select(i: number) {
    if (i === index || !cards[i]) return;
    setIndex(i);
    void Haptics.selectionAsync();
  }
  function move(i: number) {
    if (!cards[i]) return;
    list.current?.scrollToIndex({ index: i, animated: !still });
    select(i);
  }
  return (
    <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.ink }}>
        <View style={s.tools}>
          <Text style={[ui.subtitle, { color: c.paper }]}>
            {'tokenId' in cards[0] ? 'POAP deck' : 'Event deck'}
          </Text>
          <Pressable accessibilityRole="button" style={s.control} onPress={close}>
            <Text style={s.white}>Done</Text>
          </Pressable>
        </View>
        <View
          style={{ flex: 1 }}
          onLayout={({ nativeEvent: { layout } }) => {
            if (layout.width !== width || layout.height !== height) {
              offset.set(index * layout.width);
              setArea({ width: layout.width, height: layout.height });
            }
          }}
        >
          {width > 0 && (
            <Animated.FlatList<Card>
              key={width}
              ref={list}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              data={cards}
              initialNumToRender={3}
              windowSize={5}
              initialScrollIndex={index}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              keyExtractor={(item) => ('tokenId' in item ? badgeKey(item) : String(item.id))}
              onScroll={scroll}
              scrollEventThrottle={16}
              onMomentumScrollEnd={(e) => select(Math.round(e.nativeEvent.contentOffset.x / width))}
              renderItem={({ item, index: i }) => (
                <Ticket item={item} width={width} size={size} i={i} offset={offset} open={() => open(item)} />
              )}
            />
          )}
        </View>
        <View style={s.tools}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous card"
            disabled={!index}
            style={[s.control, !index && s.off]}
            onPress={() => move(index - 1)}
          >
            <Text style={s.arrow}>←</Text>
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text accessibilityLiveRegion="polite" style={s.white}>
              {index + 1} / {cards.length}
            </Text>
            <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
              {cards.length <= 12 &&
                cards.map((_, i) => (
                  <View
                    key={i}
                    style={{
                      height: 5,
                      width: i === index ? 16 : 5,
                      borderRadius: 3,
                      backgroundColor: i === index ? c.highlight : c.action,
                    }}
                  />
                ))}
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next card"
            disabled={index === cards.length - 1}
            style={[s.control, index === cards.length - 1 && s.off]}
            onPress={() => move(index + 1)}
          >
            <Text style={s.arrow}>→</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
function Ticket({
  item,
  width,
  size,
  i,
  offset,
  open,
}: {
  item: Card;
  width: number;
  size: number;
  i: number;
  offset: SharedValue<number>;
  open: () => void;
}) {
  const still = useReducedMotion();
  const motion = useAnimatedStyle(() => {
    const t = still ? 0 : Math.min(1, Math.max(-1, offset.value / width - i));
    return { transform: [{ scale: 1 - 0.12 * Math.abs(t) }, { rotate: -7 * t + 'deg' }] };
  });
  const badge = 'tokenId' in item;
  return (
    <Animated.View style={[{ width, flex: 1 }, motion]}>
      <ScrollView
        nestedScrollEnabled
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
      >
        <Pressable
          accessibilityRole="button"
          style={[
            s.ticket,
            { width: Math.min(440, width - 42), backgroundColor: CARD_PALETTES[i % CARD_PALETTES.length] },
          ]}
          onPress={open}
        >
          <View style={[ui.row, { paddingHorizontal: 20, justifyContent: 'space-between' }]}>
            <Text style={[ui.label, { letterSpacing: 1.6 }]}>KAIRO</Text>
            <Text numberOfLines={1} style={ui.meta}>
              {badge ? '#' + item.tokenId : eventState(item)}
            </Text>
          </View>
          <View style={{ alignItems: 'center', marginVertical: 18 }}>
            <View style={{ padding: 6, borderWidth: 1, borderRadius: 300, borderColor: c.lineStrong }}>
              <EventArtwork uri={item.image} size={size} />
            </View>
          </View>
          <Text style={[ui.subtitle, s.center]} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={[ui.meta, s.center, { marginTop: 5 }]} numberOfLines={2}>
            {badge
              ? [item.role, item.issuedAt && formatDate(item.issuedAt)].filter(Boolean).join(' · ')
              : [item.club, formatDate(item.startsAt)].filter(Boolean).join(' · ')}
          </Text>
          <View style={s.seam}>
            <View style={s.hole} />
            <View style={{ flex: 1, borderWidth: 1, borderStyle: 'dashed', borderColor: c.lineStrong }} />
            <View style={s.hole} />
          </View>
          <View style={[ui.row, { paddingHorizontal: 20, justifyContent: 'space-between' }]}>
            <Text style={ui.label}>{badge ? 'View POAP' : 'Explore event'}</Text>
            <Text style={ui.subtitle}>↗</Text>
          </View>
        </Pressable>
      </ScrollView>
    </Animated.View>
  );
}
const s = StyleSheet.create({
  launch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 48,
    paddingHorizontal: 15,
    borderRadius: 24,
    backgroundColor: c.lavender,
    borderWidth: 1,
    borderColor: c.line,
  },
  tools: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  control: {
    minWidth: 58,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    backgroundColor: c.action,
    paddingHorizontal: 14,
  },
  off: { opacity: 0.32 },
  white: { ...ui.label, color: c.paper },
  arrow: { color: c.paper, fontSize: 25 },
  ticket: { borderRadius: 28, paddingVertical: 22, overflow: 'hidden' },
  center: { textAlign: 'center', paddingHorizontal: 16 },
  seam: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -12, marginVertical: 9 },
  hole: { width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink },
});
