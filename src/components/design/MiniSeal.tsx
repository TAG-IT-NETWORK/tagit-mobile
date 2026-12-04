import React from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { GLYPH_STROKES, type GlyphName } from "../../tap/glyph";
import { tones, type ToneName } from "../../theme/colors";

/** A still, small seal for lists: the tone's colour and the verdict's mark. */
export function MiniSeal({ tone, glyph, size = 32 }: { tone: ToneName; glyph: GlyphName; size?: number }) {
  const t = tones[tone];
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: t.sealA,
        borderWidth: 3,
        borderColor: t.bg,
        alignItems: "center",
        justifyContent: "center",
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none">
        {GLYPH_STROKES[glyph].map((s) => (
          <Path key={s.d} d={s.d} stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    </View>
  );
}

/** The mark a saved check line carries: lines keep their tone, not their state. */
export function glyphForTone(tone: ToneName | undefined): GlyphName {
  switch (tone) {
    case "ok":
      return "check";
    case "warn":
    case "bad":
      return "alert";
    default:
      return "info";
  }
}
