import { Platform } from 'react-native';

// ─── Lancer PT design tokens ────────────────────────────────────────────────
// Every color, size and font used in the app should come from this file.
// "Stopwatch" look (Dev's pick, Dec 2026): flat near-black, warm white text, Army
// gold (#FFCC01) as the one signal color, big condensed numbers. Tier colors
// are layered on top via constants/tiers.

export const COLORS = {
  // Brand
  primary: '#FFCC01',
  secondary: '#C8B68A',
  accent: '#FFCC01',

  // Surfaces
  background: '#0C0C0B',
  surface: '#161614',
  surfaceAlt: '#1C1C1A',
  surfaceRaised: '#262624',
  border: '#2A2A27',
  overlay: 'rgba(0,0,0,0.72)',

  // Text (all pass 4.5:1 on surface)
  text: '#F3F2EE',
  textMuted: '#C9C8C2',
  textDim: '#9A9A93',
  textFaint: '#6B6B66', // decorative only, never for words people must read

  // Status
  success: '#34D399',
  danger: '#F87171',
  warning: '#FBBF24',
  info: '#C8B68A',

  // Events
  pushup: '#FFCC01',
  plank: '#F3F2EE',
  mile: '#C8B68A',

  // Podium
  gold: '#FFCC01',
  silver: '#C0C7D1',
  bronze: '#CD8B52',

  // Feature accents
  compPT: '#FFCC01',
  coaching: '#C8B68A',
  tools: '#F3F2EE',
  streak: '#FFCC01',

  // Navigation
  tabInactive: '#8A8A84',

  // Text and icons drawn on a primary/gold fill
  onPrimary: '#0C0C0B',

  // Must match app.json splash backgroundColor
  brandSplash: '#0C0C0B',
};

export const EVENT_META = {
  pushup: { key: 'pushup', label: 'Push-ups', short: 'PUSH-UPS', icon: 'barbell', color: COLORS.pushup, route: 'PushupInstruct' },
  plank:  { key: 'plank',  label: 'Plank',    short: 'PLANK',    icon: 'body',    color: COLORS.plank,  route: 'PlankInstruct' },
  mile:   { key: 'mile',   label: 'Mile run', short: 'MILE',     icon: 'walk',    color: COLORS.mile,   route: 'MileInstruct' },
};

const SYSTEM_FONT = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
});

export const FONTS = {
  // Oswald is for headings, scores and timers only.
  heading: 'Oswald_700Bold',
  subheading: 'Oswald_600SemiBold',
  display: 'Oswald_700Bold',
  // Body text uses the platform font for readability.
  regular: SYSTEM_FONT,
  light: SYSTEM_FONT,
  body: SYSTEM_FONT,
};

// Minimum readable size is 12.
export const SIZES = {
  xs: 12,
  sm: 13,
  md: 15,
  base: 16,
  lg: 18,
  xl: 22,
  xxl: 28,
  xxxl: 36,
  huge: 48,
  giant: 72,
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

export const INK = '#0C0C0B'; // text on primary/gold fills

export const RADIUS = {
  sm: 6,
  md: 14,
  lg: 20,
  xl: 24,
  round: 999,
};

export const TYPE = {
  title:    { fontFamily: FONTS.heading, fontSize: SIZES.xxxl - 4, color: COLORS.text, letterSpacing: 0 },
  heading:  { fontFamily: FONTS.heading, fontSize: SIZES.lg, color: COLORS.text, letterSpacing: 0.5 },
  overline: { fontFamily: FONTS.subheading, fontSize: SIZES.xs, color: COLORS.textDim, letterSpacing: 1, textTransform: 'uppercase' },
  body:     { fontFamily: FONTS.body, fontSize: SIZES.md, color: COLORS.textMuted, lineHeight: 21 },
  caption:  { fontFamily: FONTS.body, fontSize: SIZES.xs, color: COLORS.textDim, lineHeight: 16 },
  number:   { fontFamily: FONTS.display, color: COLORS.text },
};

// Minimum touch target (Apple HIG)
export const HIT = 44;
