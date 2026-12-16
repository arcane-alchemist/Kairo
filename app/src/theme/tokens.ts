export const COLORS = {
  // Mobile collection surfaces
  bg: '#F6F2FC',
  violet: '#321846',
  ink: '#321846',
  muted: '#605274',
  highlight: '#D5F161',
  iris: '#A99AFA',
  accent: '#AA9FD7',
  paper: '#FFFEFA',
  line: 'rgba(50, 24, 70, 0.18)',
  lineStrong: 'rgba(50, 24, 70, 0.34)',

  // Surface accents
  lavender: '#E7DDF6',
  peach: '#FECBAC',
  lime: '#CFE9A8',
  pink: '#FCCBDE',
  blue: '#BCD7F9',
  butter: '#FCE7A6',
  orange: '#FA995A',

  // Semantic statuses
  success: '#1D7A47',
  successBg: '#DFF5E8',
  danger: '#B42318',
  dangerBg: '#FEE4E2',
  warning: '#9A5B13',
  warningBg: '#FEF0C7',

  action: '#554193',
} as const;

export const CARD_PALETTES = [
  COLORS.lavender,
  COLORS.peach,
  COLORS.lime,
  COLORS.pink,
  COLORS.blue,
  COLORS.butter,
] as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const FONTS = {
  headingSemi: 'Outfit_600SemiBold',
  headingBold: 'Outfit_700Bold',
  headingExtra: 'Outfit_800ExtraBold',
  body: 'DMSans_400Regular',
  bodyMedium: 'DMSans_500Medium',
  bodySemi: 'DMSans_600SemiBold',
  bodyBold: 'DMSans_700Bold',
} as const;
