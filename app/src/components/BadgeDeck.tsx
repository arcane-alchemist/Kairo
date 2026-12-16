import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useReducedMotion, useSharedValue, type SharedValue } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { EventArtwork } from './EventCard';
import type { CollectibleItem, KairoEvent } from '../lib/types';
import { CARD_PALETTES, COLORS, FONTS } from '../theme/tokens';

type Entry = CollectibleItem | KairoEvent;

function Card({ item, owner, index, step, offset }: { item: Entry; owner?: string; index: number; step: number; offset: SharedValue<number> }) {
  const still = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const d = still ? 0 : Math.max(-1, Math.min(1, index - offset.value / step));
    return { transform: [{ translateY: 12 * Math.abs(d) }, { rotateZ: d * 7 + 'deg' }, { scale: 1 - Math.abs(d) * .14 }] };
  });
  return <Animated.View style={[{ width: step }, style]}>
    <Pressable accessibilityRole="button" style={({pressed})=>[styles.card, { backgroundColor: CARD_PALETTES[index % CARD_PALETTES.length], opacity: pressed ? .75 : 1 }]}
      onPress={() => {
        void Haptics.selectionAsync();
        if ('tokenId' in item && owner) router.push({ pathname: '/badge/[tokenId]', params: { tokenId:item.tokenId, owner, payload:JSON.stringify(item) } });
        else router.push(`/event/${item.id}`);
      }}>
      <EventArtwork uri={item.image} size={Math.min(152,step-50)} />
      <Text numberOfLines={2} style={styles.title}>{item.title}</Text>
      <Text numberOfLines={1} style={styles.meta}>{'tokenId' in item ? item.role + ' · #' + item.tokenId : item.club}</Text>
    </Pressable>
  </Animated.View>;
}

export function BadgeDeck({ items, owner }: { items: Entry[]; owner?: string }) {
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);
  const offset = useSharedValue(0);
  const scroll = useAnimatedScrollHandler(e => { offset.value = e.contentOffset.x; });
  const step = Math.min(300, Math.round(width * .76));
  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    {width > 100 && <Animated.FlatList
      horizontal snapToInterval={step} decelerationRate="fast" disableIntervalMomentum
      showsHorizontalScrollIndicator={false} data={items} initialNumToRender={3} windowSize={5}
      contentContainerStyle={{ paddingHorizontal: (width-step)/2, paddingVertical: 12 }}
      keyExtractor={item => 'tokenId' in item ? item.contractAddress + ':' + item.tokenId : String(item.id)}
      onScroll={scroll} scrollEventThrottle={16}
      onMomentumScrollEnd={e => {
        const next = Math.round(e.nativeEvent.contentOffset.x / step);
        if (next !== active) void Haptics.selectionAsync();
        setActive(next);
      }}
      renderItem={({item,index})=><Card item={item} owner={owner} index={index} offset={offset} step={step} />}
    />}
    <Text style={styles.meta} accessibilityLiveRegion="polite">{Math.min(active + 1, items.length)} of {items.length} · Tap for details</Text>
  </View>;
}
const styles = StyleSheet.create({
  card: { borderRadius: 28, padding: 16, marginHorizontal: 5, gap: 7, alignItems: 'center', justifyContent: 'center', minHeight: 260 },
  title: { color: COLORS.ink, fontFamily: FONTS.headingBold, fontSize: 21, textAlign: 'center' },
  meta: { fontFamily: FONTS.bodyMedium, fontSize: 14, textAlign: 'center', color: COLORS.ink },
});
