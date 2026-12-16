import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { COLORS, FONTS } from '../theme/tokens';
const BADGE_COLORS = {
  flower: ['#d0b6ef', '#e0cefa', '#bde366', '#3e2854'],
  planet: ['#f5a482', '#ffcf9e', '#ad9cdd', '#5b3450'],
  sun: ['#cee896', '#e5f2bb', '#ffb97c', '#42503b'],
  eye: ['#f1b6c7', '#f8d5df', '#e7f287', '#63364c'],
  music: ['#b4c9ea', '#dbe5f8', '#ec9fbd', '#34466a'],
  heart: ['#f0d985', '#f9edb7', '#ed967a', '#6b5132'],
} as const;

export type BadgeMotifKind = keyof typeof BADGE_COLORS;

export function KairoLogo({ size = 32 }: { size?: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
      <Image
        source={require('../../assets/brand.png')}
        style={{ width: size, height: size, borderRadius: size / 2 }}
      />
      <Text style={{ fontFamily: FONTS.headingBold, color: COLORS.ink, fontSize: 23 }}>Kairo</Text>
    </View>
  );
}

export function DoodleSvg({
  kind = 'spark',
  size = 44,
  color = COLORS.ink,
  fill = 'none',
}: {
  kind?: 'spark' | 'heart' | 'planet' | 'flower' | 'arrow';
  size?: number;
  color?: string;
  fill?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 90 90">
      {kind === 'spark' && (
        <Path
          d="m45 5 8 27 27 8-27 9-8 28-9-28-28-9 28-8Z"
          stroke={color}
          strokeWidth={2.4}
          fill={fill}
          strokeLinejoin="round"
        />
      )}
      {kind === 'heart' && (
        <Path
          d="M45 72C8 48 8 18 28 18c10 0 17 11 17 11s7-11 17-11c20 0 20 30-17 54Z"
          stroke={color}
          strokeWidth={2.4}
          fill={fill}
          strokeLinejoin="round"
        />
      )}
      {kind === 'planet' && (
        <G stroke={color} strokeWidth={2.4} fill={fill}>
          <Circle cx={45} cy={43} r={24} />
          <Ellipse cx={45} cy={43} rx={41} ry={11} transform="rotate(-25 45 43)" fill="none" />
        </G>
      )}
      {kind === 'flower' && (
        <G stroke={color} strokeWidth={2.4} fill={fill}>
          <Path d="M45 24C22 0 3 33 29 43 0 63 35 87 45 59c10 28 45 4 16-16C87 33 68 0 45 24Z" />
          <Circle cx={45} cy={43} r={8} />
        </G>
      )}
      {kind === 'arrow' && (
        <Path
          d="M9 65C21 25 43 17 73 31M52 12l23 18-24 16"
          stroke={color}
          strokeWidth={2.4}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </Svg>
  );
}

export function BadgeSvg({ kind = 'flower', size = 180 }: { kind?: BadgeMotifKind; size?: number }) {
  const [base, light, accent, ink] = BADGE_COLORS[kind] || BADGE_COLORS.flower;
  const gradId = `grad-${kind}`;

  return (
    <Svg width={size} height={size} viewBox="0 0 320 320">
      <Defs>
        <LinearGradient id={gradId} x1="0" y1="0" x2="0.8" y2="1">
          <Stop offset="0" stopColor={light} />
          <Stop offset="1" stopColor={base} />
        </LinearGradient>
      </Defs>
      <Circle cx={160} cy={160} r={153} fill={`url(#${gradId})`} stroke={ink} strokeWidth={2.5} />
      <Circle cx={160} cy={160} r={141} fill="none" stroke={ink} strokeWidth={1.2} />
      <Circle cx={160} cy={160} r={96} fill="none" stroke={ink} strokeWidth={1} strokeOpacity={0.35} />
      <G fill={ink}>
        <Path d="m37 152 3 7 7 2-7 3-3 7-2-7-7-3 7-2ZM283 152l3 7 7 2-7 3-3 7-2-7-7-3 7-2Z" />
      </G>
      {kind === 'flower' && (
        <G>
          <Path
            d="M160 87C143 57 111 73 123 105 91 91 72 119 102 139 67 148 77 181 111 177 91 204 116 227 140 203 144 237 179 235 182 202 208 228 234 203 212 177 245 179 252 145 219 138 247 118 228 90 197 105 207 71 174 57 160 87Z"
            fill={accent}
            stroke={ink}
            strokeWidth={3.5}
          />
          <Path
            d="M143 141v11m34-11v11m-37 12q20 23 41-1"
            fill="none"
            stroke={ink}
            strokeWidth={6}
            strokeLinecap="round"
          />
        </G>
      )}
      {kind === 'planet' && (
        <G stroke={ink} strokeWidth={4}>
          <Circle cx={160} cy={154} r={57} fill={accent} />
          <Path d="M101 153c-68 55-24 70 68 25s120-79 48-53" fill="none" strokeWidth={12} />
          <Path d="M109 199c27 2 60-12 86-27" fill="none" />
        </G>
      )}
      {kind === 'sun' && (
        <G>
          <Path
            d="m160 69 13 27 28-14-1 31 31 1-17 27 24 19-29 11 10 29-31-5-5 31-23-21-23 21-5-31-31 5 10-29-29-11 24-19-17-27 31-1-1-31 28 14Z"
            fill={accent}
            stroke={ink}
            strokeWidth={4}
          />
          <Path
            d="M143 141v11m34-11v11m-37 12q20 23 41-1"
            fill="none"
            stroke={ink}
            strokeWidth={6}
            strokeLinecap="round"
          />
        </G>
      )}
      {kind === 'eye' && (
        <G stroke={ink} strokeWidth={4} fill="none">
          <Path d="M79 153q81-100 162 0-81 100-162 0Z" fill={accent} />
          <Circle cx={160} cy={153} r={32} fill={ink} />
          <Circle cx={169} cy={142} r={10} fill={accent} stroke="none" />
        </G>
      )}
      {kind === 'music' && (
        <G stroke={ink} strokeWidth={5} fill={accent} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M130 181v-74l77-17v76" fill="none" />
          <Path d="m130 123 77-17" fill="none" />
          <Ellipse cx={115} cy={182} rx={23} ry={16} transform="rotate(-20 115 182)" />
          <Ellipse cx={192} cy={168} rx={23} ry={16} transform="rotate(-20 192 168)" />
        </G>
      )}
      {kind === 'heart' && (
        <G>
          <Path
            d="M160 209 93 147C46 89 129 59 160 110c31-51 114-21 67 37Z"
            fill={accent}
            stroke={ink}
            strokeWidth={4}
          />
          <Path
            d="m133 132-2 10m35-14-2 10m-34 17q19 19 36-3"
            fill="none"
            stroke={ink}
            strokeWidth={5}
            strokeLinecap="round"
          />
        </G>
      )}
    </Svg>
  );
}

// Same pitch, yaw, exponential follow and idle frequencies as frontend/scene.js.
export function QrMatrix({ value, size = 210 }: { value: string; size?: number }) {
  const matrix = useMemo(() => {
    if (!value) return null;
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      return qr.modules;
    } catch {
      return null;
    }
  }, [value]);

  if (!matrix) return null;
  const count = matrix.size;
  const cell = size / (count + 4);
  const offset = cell * 2;

  const rects: React.ReactNode[] = [];
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (matrix.get(r, c)) {
        rects.push(
          <Rect
            key={`${r}-${c}`}
            x={offset + c * cell}
            y={offset + r * cell}
            width={cell + 0.3}
            height={cell + 0.3}
            fill={COLORS.ink}
          />,
        );
      }
    }
  }

  return (
    <View style={styles.qrBox}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Rect x={0} y={0} width={size} height={size} rx={12} fill={COLORS.paper} />
        {rects}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  qrBox: {
    padding: 8,
    backgroundColor: COLORS.paper,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignSelf: 'center',
  },
});
