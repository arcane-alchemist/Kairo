import { useState, type PropsWithChildren } from 'react';
import { Image, Pressable as NativePressable, type PressableProps, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '../theme/tokens';

const Touch = Animated.createAnimatedComponent(NativePressable);
const spring = { damping: 16, stiffness: 310, mass: 0.65 };

export function Pressable({ style, onPressIn, onPressOut, ...props }: PressableProps) {
  const still = useReducedMotion();
  const [pressed, setPressed] = useState(false);
  const scale = useSharedValue(1);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  function respond(down: boolean) {
    if (typeof style === 'function') setPressed(down);
    if (!still) scale.set(down ? withTiming(0.966, { duration: 85 }) : withSpring(1, spring));
  }
  return (
    <Touch
      {...props}
      style={[typeof style === 'function' ? style({ pressed }) : style, motion]}
      onPressIn={(event) => {
        respond(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        respond(false);
        onPressOut?.(event);
      }}
    />
  );
}

export function WelcomeMark() {
  const still = useReducedMotion();
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', height: 144 }}>
      {[140, 116, 94].map((size, index) => (
        <Animated.View
          key={size}
          entering={still ? undefined : ZoomIn.duration(380).delay((2 - index) * 65)}
          style={{
            width: size,
            height: size,
            position: 'absolute',
            borderWidth: 1.4,
            borderRadius: size / 2,
            borderColor: COLORS.accent,
            opacity: 0.32 + index * 0.22,
          }}
        />
      ))}
      <Animated.View entering={still ? undefined : ZoomIn.springify().damping(17)}>
        <Image
          source={require('../../assets/brand.png')}
          style={{ width: 76, height: 76, borderRadius: 38 }}
        />
      </Animated.View>
    </View>
  );
}

export function Reveal({ children, art = false }: PropsWithChildren<{ art?: boolean }>) {
  const still = useReducedMotion();
  return (
    <Animated.View
      entering={
        still ? undefined : art ? ZoomIn.springify().damping(18).stiffness(185) : FadeInDown.duration(200)
      }
    >
      {children}
    </Animated.View>
  );
}

export function TabMark({ children, focused }: PropsWithChildren<{ focused: boolean }>) {
  const still = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: still ? 0 : withSpring(focused ? -2 : 0, spring) },
      { scale: still ? 1 : withSpring(focused ? 1.08 : 1, spring) },
    ],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export function Step({ children }: PropsWithChildren) {
  const still = useReducedMotion();
  return <Animated.View entering={still ? undefined : FadeIn.duration(180)}>{children}</Animated.View>;
}
