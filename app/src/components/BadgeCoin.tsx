import { useMemo, useState } from 'react';
import { Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { EventArtwork } from './EventCard';
import { turnTarget } from '../lib/memory';
import { formatDate } from '../lib/student-model';
import type { CollectibleItem } from '../lib/types';
import { COLORS as c, FONTS as f } from '../theme/tokens';

const marks = Array.from({ length: 100 }, (_, i) => {
  const theta = (i * Math.PI) / 50;
  const x = Math.cos(theta),
    y = Math.sin(theta);
  const start = i % 5 === 0 ? 106 : 109;
  return 'M' + (116 + x * start) + ' ' + (116 + y * start) + 'L' + (116 + x * 113) + ' ' + (116 + y * 113);
}).join(' ');
function Rim({ size }: { size: number }) {
  return (
    <Svg
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      width={size}
      height={size}
      viewBox="0 0 232 232"
    >
      <Circle cx={116} cy={116} r={115} stroke={c.action} strokeWidth={1.6} fill="none" />
      <Path d={marks} stroke={c.action} strokeWidth={1.25} strokeLinecap="round" />
      <Circle cx={116} cy={116} r={102} stroke={c.action} fill="none" />
    </Svg>
  );
}

export function BadgeCoin({ item, max = 230 }: { item: CollectibleItem; max?: number }) {
  const size = Math.min(max, useWindowDimensions().width - 92);
  const still = useReducedMotion();
  const angle = useSharedValue(0);
  const [turn, setTurn] = useState(0);
  const back = Math.abs(turn % 2) === 1;
  const gestures = useMemo(() => {
    function settle(next: number) {
      if (next !== turn) void Haptics.selectionAsync();
      setTurn(next);
      angle.set(still ? next : withSpring(next, { damping: 19, stiffness: 145, mass: 0.83 }));
    }
    return {
      tap: () => settle(turn + 1),
      handlers: PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.25,
        onPanResponderMove: (_, g) => {
          if (!still) angle.set(turn + Math.max(-1, Math.min(1, g.dx / 150)));
        },
        onPanResponderRelease: (_, g) => settle(turnTarget(turn, g.dx, g.vx)),
        onPanResponderTerminate: () => settle(turn),
      }).panHandlers,
    };
  }, [angle, still, turn]);
  const front = useAnimatedStyle(() => ({
    opacity: Math.cos(angle.value * Math.PI) >= 0 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: angle.value * 180 + 'deg' }],
  }));
  const reverse = useAnimatedStyle(() => ({
    opacity: Math.cos(angle.value * Math.PI) < 0 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: (angle.value + 1) * 180 + 'deg' }],
  }));
  const edge = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.min(1, Math.abs(Math.cos(angle.value * Math.PI)) + 0.042) }],
  }));
  const info = [item.role, item.issuedAt ? formatDate(item.issuedAt) : ''].filter(Boolean);
  return (
    <View style={s.center} {...gestures.handlers}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          back
            ? ['Token ' + item.tokenId, ...info, 'Show artwork'].join(', ')
            : item.title + ', show token details'
        }
        onPress={gestures.tap}
        style={s.center}
      >
        <View style={{ width: size, height: size }}>
          <Animated.View style={[s.face, { backgroundColor: c.action }, edge]} />
          <Animated.View style={[s.face, front]}>
            <Rim size={size} />
            <EventArtwork uri={item.image} size={Math.floor(size * 0.868)} />
          </Animated.View>
          <Animated.View style={[s.face, reverse]}>
            <Rim size={size} />
            <View style={[s.center, { width: size * 0.71, gap: 4 }]}>
              <Image
                source={require('../../assets/brand.png')}
                style={{ width: size * 0.19, height: size * 0.19, borderRadius: size }}
              />
              <Text
                adjustsFontSizeToFit
                numberOfLines={1}
                style={{ fontFamily: f.headingBold, fontSize: size * 0.14, color: c.ink }}
              >
                #{item.tokenId}
              </Text>
              {info.map((text, i) => (
                <Text
                  key={i}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{ fontFamily: f.bodySemi, color: c.action, fontSize: size * 0.07 }}
                >
                  {text}
                </Text>
              ))}
            </View>
          </Animated.View>
        </View>
        <Text style={s.hint}>{back ? 'Show artwork' : 'Tap or swipe to flip'}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  face: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.lavender,
    borderRadius: 500,
    overflow: 'hidden',
  },
  hint: { marginTop: 12, fontFamily: f.bodySemi, color: c.action, fontSize: 14 },
});
