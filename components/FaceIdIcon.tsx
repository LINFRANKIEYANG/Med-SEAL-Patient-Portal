import React from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

interface Props {
  size?: number;
  color?: string;
}

/** Face ID icon — Apple-style face scan outline */
export function FaceIdIcon({ size = 24, color = '#000' }: Props) {
  const s = size;

  return (
    <Svg width={s} height={s} viewBox="0 0 24 24" fill="none">
      {/* Top-left corner */}
      <Path d="M2 8V5a3 3 0 013-3h3" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      {/* Top-right corner */}
      <Path d="M16 2h3a3 3 0 013 3v3" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      {/* Bottom-left corner */}
      <Path d="M2 16v3a3 3 0 003 3h3" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      {/* Bottom-right corner */}
      <Path d="M16 22h3a3 3 0 003-3v-3" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      {/* Left eye */}
      <Path d="M8 8v2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      {/* Right eye */}
      <Path d="M16 8v2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      {/* Nose */}
      <Path d="M12 11v2" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
      {/* Mouth smile */}
      <Path d="M9 16a3 3 0 006 0" stroke={color} strokeWidth={1.8} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
