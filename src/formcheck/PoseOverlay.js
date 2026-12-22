// Draws the tracked MoveNet skeleton over a 'cover'-scaled camera preview.
import React from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { SKELETON, MIN_SCORE } from './poseMath';

export default function PoseOverlay({ pose, viewWidth, viewHeight, color = '#22C55E' }) {
  const { keypoints, width, height } = pose;
  if (!width || !height) return null;
  // Same math as the preview's 'cover' resize: scale to fill, crop the overflow evenly.
  const scale = Math.max(viewWidth / width, viewHeight / height);
  const ox = (viewWidth - width * scale) / 2;
  const oy = (viewHeight - height * scale) / 2;
  const pt = k => ({ x: k.x * scale + ox, y: k.y * scale + oy });

  return (
    <Svg style={StyleSheet.absoluteFill} width={viewWidth} height={viewHeight} pointerEvents="none">
      {SKELETON.map(([a, b]) => {
        const ka = keypoints[a], kb = keypoints[b];
        if (!ka || !kb || ka.score < MIN_SCORE || kb.score < MIN_SCORE) return null;
        const pa = pt(ka), pb = pt(kb);
        return (
          <Line key={`${a}-${b}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y}
            stroke={color} strokeWidth={4} strokeLinecap="round" opacity={0.9} />
        );
      })}
      {keypoints.map((k, i) => (k.score >= MIN_SCORE ? (
        <Circle key={i} cx={pt(k).x} cy={pt(k).y} r={5} fill="#FFFFFF" stroke={color} strokeWidth={2} />
      ) : null))}
    </Svg>
  );
}
