// Badge artwork: a flat insignia drawn in SVG. The outline shape shows the
// level (bronze = round medal, silver = shield, gold = hexagon, platinum =
// eight-point star) and the glyph inside shows what the badge is for.
// Earned: solid metal fill with a dark mark. Locked: outline only, in COLORS.border.
//
// Props: badge (an entry from BADGES), size (px, default 48), locked (bool).
import React from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { BADGE_LEVELS } from '../constants/badges';

// Metal per level. Gold follows the app's primary gold.
function metalFor(level) {
  if (level === 'gold') return COLORS.primary || BADGE_LEVELS.gold.color;
  return BADGE_LEVELS[level]?.color || BADGE_LEVELS.bronze.color;
}

// All shapes are drawn in a 100 x 100 box.
function star8() {
  const pts = [];
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2;
    const r = i % 2 === 0 ? 49 : 38;
    pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
const HEX = '50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5';
const STAR = star8();
const SHIELD = 'M50 4 L90 16 V48 C90 72 72 88 50 96 C28 88 10 72 10 48 V16 Z';

function Shape({ level, fill, stroke }) {
  const common = { fill, stroke, strokeWidth: 4, strokeLinejoin: 'round' };
  switch (level) {
    case 'silver':   return <Path d={SHIELD} {...common} />;
    case 'gold':     return <Polygon points={HEX} {...common} />;
    case 'platinum': return <Polygon points={STAR} {...common} />;
    default:         return <Circle cx="50" cy="50" r="46" {...common} />;
  }
}

export default function BadgeIcon({ badge, size = 48, locked = false }) {
  const level = badge?.level || 'bronze';
  const metal = metalFor(level);
  const fill = locked ? 'none' : metal;
  const stroke = locked ? COLORS.border : metal;
  const mark = locked ? COLORS.textFaint : (COLORS.onPrimary || COLORS.background || '#000');
  // Inner ring on earned badges gives a struck-metal edge without gradients.
  const ring = locked ? null : (
    <Circle cx="50" cy={level === 'silver' ? 47 : 50} r={level === 'platinum' ? 28 : 33}
      fill="none" stroke={mark} strokeOpacity={0.35} strokeWidth={2} />
  );
  const glyph = Math.round(size * (level === 'platinum' ? 0.36 : 0.42));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
      <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Shape level={level} fill={fill} stroke={stroke} />
        {ring}
      </Svg>
      <Ionicons name={badge?.ion || 'medal'} size={glyph} color={mark}
        style={level === 'silver' ? { marginTop: -size * 0.05 } : null} />
    </View>
  );
}
