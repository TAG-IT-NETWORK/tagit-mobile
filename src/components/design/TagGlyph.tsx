import React from "react";
import Svg, { Path } from "react-native-svg";

/**
 * The tag symbol: three arcs, as in the web page's checking ring
 * (apps/verify/src/components/checking.tsx).
 */
export function TagGlyph({ size = 52, color, strokeWidth = 3.2 }: { size?: number; color: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <Path d="M15 17c4 4.4 4 9.6 0 14" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M23 12c7 7.2 7 16.8 0 24" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
      <Path d="M31 7c10 10.4 10 23.6 0 34" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </Svg>
  );
}
