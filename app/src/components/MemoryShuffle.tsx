import { memo, useEffect, useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SvgXml } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  PRESS_BACK_SVG,
  PRESS_FRONT_SVG,
  PRESS_HEAD_SVG,
  PRESS_TRAVEL_Y,
  PRESS_VIEWBOX_WIDTH,
  PRESS_VIEWBOX_HEIGHT,
} from '../lib/generated-svgs';
import { drawBadge } from '../lib/memory';
import type { CollectibleItem } from '../lib/types';
import { COLORS as c, FONTS as f } from '../theme/tokens';
import { Pressable, Reveal } from './Motion';
import { openBadge } from './Collection';
import { BadgeCoin } from './BadgeCoin';

const Machine = memo(function Machine({
  width,
  progress,
}: {
  width: number;
  progress?: SharedValue<number>;
}) {
  const height = (width * PRESS_VIEWBOX_HEIGHT) / PRESS_VIEWBOX_WIDTH;
  const down = (PRESS_TRAVEL_Y * width) / PRESS_VIEWBOX_WIDTH;
  const stroke = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(progress?.value ?? 0, [0, 0.42, 0.62, 1], [0, down, down, 0]) }],
  }));
  return (
    <View pointerEvents="none" style={{ width, height }}>
      <SvgXml xml={PRESS_BACK_SVG} width={width} height={height} />
      <Animated.View style={[StyleSheet.absoluteFill, stroke]}>
        <SvgXml xml={PRESS_HEAD_SVG} width={width} height={height} />
      </Animated.View>
      <View style={StyleSheet.absoluteFill}>
        <SvgXml xml={PRESS_FRONT_SVG} width={width} height={height} />
      </View>
    </View>
  );
});

type Props = { items: CollectibleItem[]; wallet: string };
export function MemoryShuffle({ items, wallet }: Props) {
  const [open, setOpen] = useState(false);
  const history = useRef<string[]>([]);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Memory shuffle. Rediscover a collected POAP"
        style={s.strip}
        onPress={() => setOpen(true)}
      >
        <Machine width={92} />
        <View style={{ flex: 1 }}>
          <Text style={s.heading}>Memory shuffle</Text>
          <Text style={s.note}>Rediscover a POAP</Text>
        </View>
        <Text style={{ fontSize: 26, color: c.highlight }}>→</Text>
      </Pressable>
      {open && (
        <ShuffleSheet
          close={() => setOpen(false)}
          wallet={wallet}
          draw={() => drawBadge(items, history.current)}
          remember={(keys) => {
            history.current = keys;
          }}
        />
      )}
    </>
  );
}
function impact() {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}
function ShuffleSheet({
  close,
  wallet,
  draw,
  remember,
}: {
  close: () => void;
  wallet: string;
  draw: () => ReturnType<typeof drawBadge>;
  remember: (keys: string[]) => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const still = useReducedMotion();
  const progress = useSharedValue(0);
  const [result, setResult] = useState<CollectibleItem | null>(null);
  const [busy, setBusy] = useState(false);
  const active = useRef(false);
  useEffect(
    () => () => {
      active.current = false;
      cancelAnimation(progress);
    },
    [progress],
  );
  useAnimatedReaction(
    () => progress.value >= 0.42,
    (hit, prev) => {
      if (hit && !prev) scheduleOnRN(impact);
    },
  );
  function press() {
    if (active.current) return;
    const pick = draw();
    if (!pick) return;
    active.current = true;
    setBusy(true);
    setResult(null);
    function finish() {
      if (!active.current || !pick) return;
      active.current = false;
      remember(pick.history);
      setResult(pick.item);
      setBusy(false);
    }
    if (still) {
      finish();
      return;
    }
    progress.set(0);
    progress.set(
      withTiming(1, { duration: 1400, easing: Easing.bezier(0.45, 0, 0.25, 1) }, (done) => {
        if (done) scheduleOnRN(finish);
      }),
    );
  }
  const size = Math.min(width - 36, 370);
  return (
    <Modal
      transparent
      visible
      animationType={still ? 'none' : 'fade'}
      onRequestClose={close}
      statusBarTranslucent
    >
      <View style={s.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <ScrollView
          style={[s.sheet, { maxHeight: height - insets.top }]}
          contentContainerStyle={{ padding: 18, paddingBottom: 18 + insets.bottom, gap: 14 }}
        >
          <View style={s.row}>
            <Text style={[s.heading, { fontSize: 24, flex: 1 }]}>Memory shuffle</Text>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" style={s.close} onPress={close}>
              <Text style={s.heading}>×</Text>
            </Pressable>
          </View>
          <View
            style={[
              s.stage,
              { minHeight: Math.max(size * 0.7, 246) },
              result && { backgroundColor: c.paper },
            ]}
          >
            {result ? (
              <Reveal art>
                <BadgeCoin item={result} max={184} />
              </Reveal>
            ) : (
              <Pressable accessible={false} disabled={busy} onPress={press}>
                <Machine width={size} progress={progress} />
              </Pressable>
            )}
          </View>
          <Text accessibilityLiveRegion="polite" style={[s.note, { textAlign: 'center', fontSize: 16 }]}>
            {result
              ? result.title
              : busy
                ? 'Choosing a memory…'
                : 'Reveal a badge already in this collection. No minting or fees.'}
          </Text>
          <View style={s.row}>
            {result && (
              <Pressable
                style={[s.button, { backgroundColor: c.lavender }]}
                onPress={press}
                accessibilityRole="button"
              >
                <Text style={s.label}>Press again</Text>
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={s.button}
              onPress={
                result
                  ? () => {
                      close();
                      openBadge(result, wallet);
                    }
                  : press
              }
            >
              <Text style={s.label}>{result ? 'View POAP' : busy ? 'Pressing…' : 'Press to reveal'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  strip: {
    backgroundColor: c.ink,
    borderRadius: 22,
    flexDirection: 'row',
    paddingVertical: 6,
    paddingLeft: 4,
    paddingRight: 20,
    alignItems: 'center',
    gap: 8,
  },
  heading: { fontFamily: f.headingBold, fontSize: 19, color: c.paper },
  note: { fontFamily: f.bodyMedium, color: c.lavender, fontSize: 14 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(24,9,36,.55)' },
  sheet: { flexGrow: 0, backgroundColor: c.ink, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: c.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stage: { alignItems: 'center', justifyContent: 'center', borderRadius: 20, overflow: 'hidden' },
  button: {
    flex: 1,
    minHeight: 52,
    padding: 10,
    backgroundColor: c.highlight,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: f.bodyBold, fontSize: 16, color: c.ink, textAlign: 'center' },
});
