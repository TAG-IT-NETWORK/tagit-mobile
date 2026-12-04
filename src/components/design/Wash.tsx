import React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { toneRgba, type ToneName } from "../../theme/colors";

/**
 * The colour wash at the top of a page, in the verdict's colour: strongest
 * at the very top, gone by the product (the web page's `.wash`). Decoration
 * only; it sits behind everything and takes no touches.
 */
export function Wash({ tone, height = 320 }: { tone: ToneName; height?: number }) {
  const id = `wash-${tone}`;
  return (
    <View pointerEvents="none" style={[styles.wash, { height }]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={`${id}-r`} cx="50%" cy="0%" rx="60%" ry="114%" fx="50%" fy="0%">
            <Stop offset="0" stopColor={toneRgba(tone, 1)} stopOpacity={0.17} />
            <Stop offset="0.42" stopColor={toneRgba(tone, 1)} stopOpacity={0.07} />
            <Stop offset="0.78" stopColor={toneRgba(tone, 1)} stopOpacity={0} />
          </RadialGradient>
          <LinearGradient id={`${id}-l`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={toneRgba(tone, 1)} stopOpacity={0.05} />
            <Stop offset="0.97" stopColor={toneRgba(tone, 1)} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-l)`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-r)`} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wash: { position: "absolute", top: 0, left: 0, right: 0 },
});
