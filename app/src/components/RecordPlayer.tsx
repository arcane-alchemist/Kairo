import { memo, useCallback, useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { player } from '../lib/turntable.generated';
import { COLORS as c, FONTS as f } from '../theme/tokens';
import { Pressable } from './Motion';
import { EventArtwork } from './EventCard';
import type { CollectibleItem } from '../lib/types';

export function RecordPlayer({ item }: { item: CollectibleItem }) {
  const [open, setOpen] = useState(false);
  const still = useReducedMotion();
  return (
    <>
      <Pressable style={s.launch} accessibilityRole="button" onPress={() => setOpen(true)}>
        <Text style={s.label}>◎ Spin on turntable</Text>
      </Pressable>
      {open && (
        <Modal visible animationType={still ? 'none' : 'fade'} onRequestClose={() => setOpen(false)}>
          <Player item={item} close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}

const Parts = memo(function Parts({ width, front = false }: { width: number; front?: boolean }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <SvgXml
        xml={front ? player.front : player.base}
        width={width}
        height={(width * player.height) / player.width}
      />
    </View>
  );
});

function Player({ item, close }: { item: CollectibleItem; close: () => void }) {
  const width = Math.min(510, useWindowDimensions().width - 32);
  const k = width / player.width;
  const size = player.diameter * k;
  const still = useReducedMotion();
  const [rpm, setRpm] = useState(100 / 3);
  const [reverse, setReverse] = useState(false);
  const [playing, setPlaying] = useState(!still);
  const speed = useSharedValue(0);
  const angle = useSharedValue(0);
  const tick = useFrameCallback(
    useCallback(
      ({ timeSincePreviousFrame: ms }: { timeSincePreviousFrame: number | null }) => {
        'worklet';
        if (ms) angle.set((angle.value + speed.value * Math.min(ms, 100) * 0.006) % 360);
      },
      [angle, speed],
    ),
    false,
  );
  useEffect(() => {
    tick.setActive(playing);
    speed.set(playing ? withTiming(reverse ? -rpm : rpm, { duration: 300 }) : 0);
    return () => tick.setActive(false);
  }, [playing, reverse, rpm, speed, tick]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: angle.value + 'deg' }] }));
  function toggle() {
    void Haptics.selectionAsync();
    if (still) angle.set((angle.get() + (reverse ? -1 : 1) * rpm * 6) % 360);
    else setPlaying((p) => !p);
  }
  const action = still ? 'Step 1 sec' : playing ? 'Pause' : 'Spin';
  const speedLabel = rpm === 45 ? '45' : '33⅓';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ink }}>
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.row}>
          <Text style={[s.text, { flex: 1, letterSpacing: 1.6 }]}>KAIRO / #{item.tokenId}</Text>
          <Pressable accessibilityRole="button" onPress={close} style={s.secondary}>
            <Text style={s.text}>Done</Text>
          </Pressable>
        </View>
        <View style={{ gap: 4 }}>
          <Text style={s.heading} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={s.sub}>Badge turntable · Visual only</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action + ' record'}
          onPress={toggle}
          style={{ width, height: player.height * k }}
        >
          <Parts width={width} />
          <View
            style={{
              position: 'absolute',
              left: player.cx * k - size / 2,
              top: player.cy * k - size / 2,
              width: size,
              height: size,
              transform: [{ scaleY: player.ratio }],
            }}
          >
            <Animated.View style={spin}>
              <EventArtwork uri={item.image} size={size} />
            </Animated.View>
          </View>
          <Parts width={width} front />
        </Pressable>
        <View style={{ gap: 16 }}>
          <Text accessibilityLiveRegion="polite" style={s.readout}>
            {reverse ? '↶  Reverse' : '↷  Forward'} · {speedLabel} RPM
            {!playing && !still ? '  ·  Paused' : ''}
          </Text>
          <View style={[s.row, { justifyContent: 'center', flexWrap: 'wrap' }]}>
            <Pressable
              style={s.secondary}
              accessibilityLabel="Reverse direction"
              accessibilityRole="button"
              accessibilityState={{ selected: reverse }}
              onPress={() => {
                void Haptics.selectionAsync();
                setReverse((r) => !r);
              }}
            >
              <Text style={s.text}>Reverse</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={s.primary} onPress={toggle}>
              <Text style={s.label}>{action}</Text>
            </Pressable>
            <Pressable
              style={s.secondary}
              accessibilityLabel="Change speed"
              accessibilityRole="button"
              onPress={() => {
                void Haptics.selectionAsync();
                setRpm((r) => (r === 45 ? 100 / 3 : 45));
              }}
            >
              <Text style={s.text}>{rpm === 45 ? '33⅓' : '45'} RPM</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const button = {
  minHeight: 50,
  paddingHorizontal: 16,
  borderRadius: 28,
  justifyContent: 'center',
  alignItems: 'center',
} as const;
const s = StyleSheet.create({
  launch: { ...button, marginTop: 14, backgroundColor: c.lavender },
  label: { color: c.ink, fontFamily: f.bodyBold, fontSize: 15 },
  page: { flexGrow: 1, justifyContent: 'space-between', padding: 16, gap: 22, alignItems: 'center' },
  row: { width: '100%', alignItems: 'center', flexDirection: 'row', gap: 9 },
  text: { fontFamily: f.bodyBold, fontSize: 15, color: c.paper },
  heading: { fontFamily: f.headingBold, fontSize: 31, color: c.paper, textAlign: 'center' },
  sub: { fontFamily: f.bodyMedium, color: c.lavender, fontSize: 16, textAlign: 'center' },
  readout: { fontFamily: f.bodyBold, color: c.highlight, fontSize: 16, textAlign: 'center' },
  primary: { ...button, backgroundColor: c.highlight, minWidth: 94 },
  secondary: { ...button, backgroundColor: c.action },
});
