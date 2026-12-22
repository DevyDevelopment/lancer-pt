// Rank emblems: one fitness icon per rank, drawn flat so they read at any size.
// The frame steps up with rank (circle → shield → hexagon → star) and the color
// follows TIER_COLORS. To change one emblem, edit its entry in EMBLEMS only.
import React from 'react';
import Svg, { Circle, Rect, Path, Polygon, Polyline, G } from 'react-native-svg';
import { TIER_COLORS } from '../constants/tiers';
import { COLORS } from '../constants/theme';

const INK = COLORS.onPrimary;

// Each entry draws in a 120×120 box with c = rank color and k = ink.
// 1 Squire stopwatch · 2 Footman runner · 3 Rider weight plate · 4 Lancer dumbbell
// 5 Outrider push-up · 6 Vanguard barbell · 7 Knight heart rate · 8 Champion trophy
// 9 Warlord crossed dumbbells · 10 IronMan/IronWoman crest
const EMBLEMS = {
  1: (c, k) => (
    <>
      <Circle cx="60" cy="60" r="52" fill="none" stroke={c} strokeWidth="5" />
      <G transform="translate(60 58) scale(1) translate(-60 -62)">
      <Circle cx="60" cy="66" r="24" fill="none" stroke={c} strokeWidth="6" />
      <Rect x="55" y="30" width="10" height="8" rx="2" fill={c} />
      <Rect x="80" y="40" width="7" height="7" rx="2" fill={c} transform="rotate(45 83 43)" />
      <Path d="M60 66 L60 52" stroke={c} strokeWidth="5" strokeLinecap="round" /></G>
    </>
  ),
  2: (c, k) => (
    <>
      <Circle cx="60" cy="60" r="52" fill="none" stroke={c} strokeWidth="5" />
      <G transform="translate(60 60) scale(0.95) translate(-60 -62)">
      <Circle cx="72" cy="32" r="7" fill={c} />
      <Path d="M67 42 L57 64 M64 48 L78 58 M64 48 L50 52 M57 64 L70 78 L64 94 M57 64 L46 78 L34 76" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></G>
    </>
  ),
  3: (c, k) => (
    <>
      <Circle cx="60" cy="60" r="54" fill={c} />
      <Circle cx="60" cy="60" r="32" fill={k} />
      <Circle cx="60" cy="60" r="24" fill="none" stroke={c} strokeWidth="2" />
      <Circle cx="60" cy="60" r="8" fill={c} />
      <Rect x="44" y="34" width="32" height="7" rx="3.5" fill={c} />
      <Rect x="44" y="79" width="32" height="7" rx="3.5" fill={c} />
    </>
  ),
  4: (c, k) => (
    <>
      <Path d="M60 8 L104 22 V60 C104 88 85 104 60 114 C35 104 16 88 16 60 V22 Z" fill="none" stroke={c} strokeWidth="5" />
      <G transform="translate(60 58) scale(0.78) translate(-60 -62)">
      <Rect x="36" y="59" width="48" height="7" fill={c} />
      <Rect x="27" y="45" width="11" height="35" rx="3" fill={c} />
      <Rect x="82" y="45" width="11" height="35" rx="3" fill={c} />
      <Rect x="19" y="52" width="7" height="21" rx="2" fill={c} />
      <Rect x="94" y="52" width="7" height="21" rx="2" fill={c} /></G>
    </>
  ),
  5: (c, k) => (
    <>
      <Path d="M60 8 L104 22 V60 C104 88 85 104 60 114 C35 104 16 88 16 60 V22 Z" fill="none" stroke={c} strokeWidth="5" />
      <G transform="translate(60 60) scale(0.78) translate(-60 -62)">
      <Circle cx="90" cy="48" r="7" fill={c} />
      <Path d="M24 76 L80 58 M78 58 L80 80 M24 76 L22 82 M14 84 H104" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></G>
    </>
  ),
  6: (c, k) => (
    <>
      <Path d="M60 8 L104 22 V60 C104 88 85 104 60 114 C35 104 16 88 16 60 V22 Z" fill={c} />
      <G transform="translate(60 58) scale(0.8) translate(-60 -62)">
      <Rect x="14" y="59" width="92" height="6" fill={k} />
      <Rect x="24" y="38" width="9" height="48" rx="2" fill={k} />
      <Rect x="35" y="45" width="7" height="34" rx="2" fill={k} />
      <Rect x="87" y="38" width="9" height="48" rx="2" fill={k} />
      <Rect x="78" y="45" width="7" height="34" rx="2" fill={k} /></G>
    </>
  ),
  7: (c, k) => (
    <>
      <Polygon points="60,6 107,33 107,87 60,114 13,87 13,33" fill={c} />
      <G transform="translate(60 60) scale(0.85) translate(-60 -62)">
      <Polyline points="20,64 42,64 50,44 62,86 72,54 78,64 100,64" fill="none" stroke={k} strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" /></G>
    </>
  ),
  8: (c, k) => (
    <>
      <Polygon points="60,6 107,33 107,87 60,114 13,87 13,33" fill={c} />
      <Polygon points="60,16 98,38 98,82 60,104 22,82 22,38" fill="none" stroke={k} strokeWidth="3" />
      <G transform="translate(60 60) scale(0.78) translate(-60 -62)">
      <Path d="M42 32 H78 V48 C78 62 70 70 60 70 C50 70 42 62 42 48 Z" fill={k} />
      <Path d="M42 38 H32 C32 50 36 56 44 58 M78 38 H88 C88 50 84 56 76 58" fill="none" stroke={k} strokeWidth="5" />
      <Rect x="56" y="70" width="8" height="12" fill={k} />
      <Rect x="44" y="82" width="32" height="8" rx="2" fill={k} /></G>
    </>
  ),
  9: (c, k) => (
    <>
      <Polygon points="60.0,4.0 76.1,21.2 99.6,20.4 98.8,43.9 116.0,60.0 98.8,76.1 99.6,99.6 76.1,98.8 60.0,116.0 43.9,98.8 20.4,99.6 21.2,76.1 4.0,60.0 21.2,43.9 20.4,20.4 43.9,21.2" fill={c} />
      <G transform="translate(60 60) scale(0.72) translate(-60 -62)">
      <G transform="rotate(-40 60 62)">
      <G transform="translate(60 62) scale(0.85) translate(-60 -62)">
      <Rect x="36" y="59" width="48" height="7" fill={k} />
      <Rect x="27" y="45" width="11" height="35" rx="3" fill={k} />
      <Rect x="82" y="45" width="11" height="35" rx="3" fill={k} />
      <Rect x="19" y="52" width="7" height="21" rx="2" fill={k} />
      <Rect x="94" y="52" width="7" height="21" rx="2" fill={k} /></G></G>
      <G transform="rotate(40 60 62)">
      <G transform="translate(60 62) scale(0.85) translate(-60 -62)">
      <Rect x="36" y="59" width="48" height="7" fill={k} />
      <Rect x="27" y="45" width="11" height="35" rx="3" fill={k} />
      <Rect x="82" y="45" width="11" height="35" rx="3" fill={k} />
      <Rect x="19" y="52" width="7" height="21" rx="2" fill={k} />
      <Rect x="94" y="52" width="7" height="21" rx="2" fill={k} /></G></G></G>
    </>
  ),
  10: (c, k) => (
    <>
      <Circle cx="60" cy="60" r="57" fill="none" stroke={c} strokeWidth="3" />
      <Polygon points="60.0,10.0 74.5,24.9 95.4,24.6 95.1,45.5 110.0,60.0 95.1,74.5 95.4,95.4 74.5,95.1 60.0,110.0 45.5,95.1 24.6,95.4 24.9,74.5 10.0,60.0 24.9,45.5 24.6,24.6 45.5,24.9" fill={c} />
      <G transform="translate(60 64) scale(0.62) translate(-60 -62)">
      <Rect x="14" y="59" width="92" height="6" fill={k} />
      <Rect x="24" y="38" width="9" height="48" rx="2" fill={k} />
      <Rect x="35" y="45" width="7" height="34" rx="2" fill={k} />
      <Rect x="87" y="38" width="9" height="48" rx="2" fill={k} />
      <Rect x="78" y="45" width="7" height="34" rx="2" fill={k} /></G>
      <Polygon points="60.0,32.0 62.0,37.2 67.6,37.5 63.2,41.1 64.7,46.5 60.0,43.4 55.3,46.5 56.8,41.1 52.4,37.5 58.0,37.2" fill={k} />
    </>
  ),
};

/**
 * <RankEmblem tier={4} size={48} />
 * inverted swaps the rank color and ink, for drawing on a rank-colored background.
 */
export default function RankEmblem({ tier = 1, size = 48, inverted = false, style }) {
  const t = EMBLEMS[tier] ? tier : 1;
  const color = TIER_COLORS[t] || COLORS.textDim;
  const c = inverted ? INK : color;
  const k = inverted ? color : INK;
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120" style={style}
      accessibilityRole="image" accessibilityLabel={`Rank ${t} emblem`}>
      {EMBLEMS[t](c, k)}
    </Svg>
  );
}
