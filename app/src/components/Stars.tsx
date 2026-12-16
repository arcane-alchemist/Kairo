import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { readStars, toggleStar } from '../lib/memory';
import { Pressable } from './Motion';
import { COLORS as c } from '../theme/tokens';

export function useWalletStars(wallet: string, notify: (message: string) => void) {
  const key = wallet ? 'kairo:stars:v1:' + wallet.toLowerCase() : '';
  const [saved, setSaved] = useState<{ key: string; keys: string[] }>();
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    if (key)
      void AsyncStorage.getItem(key)
        .then((value) => {
          if (active) setSaved({ key, keys: readStars(value) });
        })
        .catch(() => {
          if (active) notify('Could not load stars on this device.');
        });
    return () => {
      active = false;
    };
  }, [key, notify]);
  const ready = !!key && saved?.key === key;
  const keys = ready ? saved.keys : [];
  async function toggle(id: string) {
    if (!ready || saving.current) return;
    saving.current = true;
    const next = toggleStar(keys, id);
    setSaved({ key, keys: next });
    void Haptics.selectionAsync();
    try {
      await AsyncStorage.setItem(key, JSON.stringify(next));
    } catch {
      setSaved((prev) => (prev?.key === key ? saved : prev));
      notify('Could not save the star. Please try again.');
    } finally {
      saving.current = false;
    }
  }
  return { keys, ready, toggle };
}
export function Star({ selected, title, toggle }: { selected: boolean; title: string; toggle: () => void }) {
  const still = useReducedMotion();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={(selected ? 'Unstar ' : 'Star ') + title}
      accessibilityState={{ selected }}
      onPress={toggle}
      style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View
        key={String(selected)}
        entering={selected && !still ? ZoomIn.springify().duration(340).dampingRatio(0.62) : undefined}
      >
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path
            d="M12 2L15.1 8.3 22 9.3 17 14.2 18.2 21 12 17.8 5.8 21 7 14.2 2 9.3 8.9 8.3Z"
            fill={selected ? c.highlight : 'none'}
            stroke={c.ink}
            strokeWidth={1.8}
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
    </Pressable>
  );
}
