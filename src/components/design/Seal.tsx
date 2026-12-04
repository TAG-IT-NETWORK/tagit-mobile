import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { GLYPH_STROKES, type GlyphName } from "../../tap/glyph";
import { tones, toneRgba, type ToneName } from "../../theme/colors";

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** How long the seal's own entrance lasts, from its start (ms). */
export const SEAL_ENTRANCE_MS = 1300;

const POP = Easing.bezier(0.2, 0.9, 0.3, 1.25);
const OUT = Easing.bezier(0.2, 0.6, 0.3, 1);
const DRAW = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * The verdict's seal, as on the web page (stage.module.css): a disc in the
 * verdict's colours with its mark, a soft halo, two rings that leave it once,
 * a flare as it arrives, and a band of light across it for good news only.
 *
 * The seal is decoration; the words next to it carry the verdict, so it is
 * hidden from screen readers. `play` runs the entrance once; without it (or
 * with motion turned off) the finished seal is drawn at once.
 */
export function Seal({
  tone,
  glyph,
  size = 72,
  play = true,
  delay = 0,
}: {
  tone: ToneName;
  glyph: GlyphName;
  size?: number;
  play?: boolean;
  /** When the entrance starts (ms). */
  delay?: number;
}) {
  const end = delay + SEAL_ENTRANCE_MS;
  // One clock for everything that can run on the native thread, one for the
  // mark's strokes (a dash offset cannot).
  const tN = useRef(new Animated.Value(play ? 0 : end)).current;
  const tJ = useRef(new Animated.Value(play ? 0 : end)).current;

  useEffect(() => {
    if (!play) {
      tN.setValue(end);
      tJ.setValue(end);
      return;
    }
    tN.setValue(0);
    tJ.setValue(0);
    const run = Animated.parallel([
      Animated.timing(tN, { toValue: end, duration: end, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(tJ, { toValue: end, duration: end, easing: Easing.linear, useNativeDriver: false }),
    ]);
    run.start();
    return () => run.stop();
  }, [play, end, tN, tJ]);

  const d = delay;
  const at = (input: number[], output: number[], easing?: (v: number) => number) =>
    tN.interpolate({ inputRange: input, outputRange: output, easing, extrapolate: "clamp" });

  const disc = {
    opacity: at([d, d + 160], [0, 1]),
    transform: [{ scale: at([d, d + 400], [0.6, 1], POP) }],
  };
  const halo = {
    opacity: at([d, d + 418, d + 1100], [0, 1, 0.6]),
    transform: [{ scale: at([d, d + 418, d + 1100], [0.55, 1.12, 1]) }],
  };
  const flare = {
    opacity: at([d, d + 315, d + 1050], [0, 1, 0]),
    transform: [{ scale: at([d, d + 1050], [0.4, 1.15]) }],
  };
  const ring = (start: number) => ({
    opacity: at([start - 1, start, start + 900], [0, 0.75, 0]),
    transform: [{ scale: at([start, start + 900], [1, 2.15], OUT) }],
  });
  const sheen = {
    transform: [{ translateX: at([d + 500, d + 1250], [-size * 1.2, size * 1.2], Easing.inOut(Easing.ease)) }, { rotate: "22deg" }],
  };

  const t = tones[tone];
  const outer = size + 12;
  const markSize = Math.round(size * 0.53);
  const id = `seal-${tone}-${size}`;

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {/* The wider flare, then the halo: both behind the disc. */}
      <Animated.View style={[styles.glow, around(size, 1.7), flare]}>
        <Glow tone={tone} id={`${id}-f`} strength={0.22} />
      </Animated.View>
      <Animated.View style={[styles.glow, around(size, 0.64), halo]}>
        <Glow tone={tone} id={`${id}-h`} strength={0.3} />
      </Animated.View>

      <Animated.View style={[styles.layer, styles.ring, { borderRadius: size / 2, borderColor: toneRgba(tone, 0.5) }, ring(d + 100)]} />
      <Animated.View style={[styles.layer, styles.ring, { borderRadius: size / 2, borderColor: toneRgba(tone, 0.5) }, ring(d + 300)]} />

      <Animated.View
        style={[
          styles.layer,
          {
            shadowColor: t.sealB,
            shadowOpacity: 0.45,
            shadowRadius: 13,
            shadowOffset: { width: 0, height: 12 },
            elevation: 8,
            borderRadius: size / 2,
          },
          disc,
        ]}
      >
        <Svg width={outer} height={outer} style={{ position: "absolute", left: -6, top: -6 }}>
          <Defs>
            <LinearGradient id={`${id}-d`} x1="0.28" y1="0" x2="0.72" y2="1">
              <Stop offset="0" stopColor={t.sealA} />
              <Stop offset="1" stopColor={t.sealB} />
            </LinearGradient>
            <LinearGradient id={`${id}-s`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.28} />
              <Stop offset="0.35" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="0.8" stopColor="#000000" stopOpacity={0} />
              <Stop offset="1" stopColor="#000000" stopOpacity={0.14} />
            </LinearGradient>
          </Defs>
          <Circle cx={outer / 2} cy={outer / 2} r={outer / 2} fill={toneRgba(tone, 0.1)} />
          <Circle cx={outer / 2} cy={outer / 2} r={size / 2} fill={`url(#${id}-d)`} />
          <Circle cx={outer / 2} cy={outer / 2} r={size / 2} fill={`url(#${id}-s)`} />
        </Svg>

        {/* The band of light: good news only. */}
        {tone === "ok" ? (
          <View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, overflow: "hidden" }]}>
            <Animated.View style={[styles.sheen, { width: size * 0.42, height: size * 1.6, top: -size * 0.3, left: size * 0.29 }, sheen]}>
              <Svg width="100%" height="100%">
                <Defs>
                  <LinearGradient id={`${id}-b`} x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0} />
                    <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0.5} />
                    <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                  </LinearGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id}-b)`} />
              </Svg>
            </Animated.View>
          </View>
        ) : null}

        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <Svg width={markSize} height={markSize} viewBox="0 0 24 24" fill="none">
            {GLYPH_STROKES[glyph].map((stroke) => (
              <AnimatedPath
                key={stroke.d}
                d={stroke.d}
                stroke="#FFFFFF"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[stroke.length, stroke.length + 1]}
                strokeDashoffset={tJ.interpolate({
                  inputRange: [d + 140, d + 540],
                  outputRange: [stroke.length + 0.5, 0],
                  easing: DRAW,
                  extrapolate: "clamp",
                })}
              />
            ))}
          </Svg>
        </View>
      </Animated.View>
    </View>
  );
}

/** A layer that reaches `by` times the seal's size past each of its edges. */
function around(size: number, by: number) {
  const pad = size * by;
  return { left: -pad, top: -pad, width: size + pad * 2, height: size + pad * 2 };
}

/** A soft round light in the tone's colour, fading to nothing at its edge. */
function Glow({ tone, id, strength }: { tone: ToneName; id: string; strength: number }) {
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <RadialGradient id={id} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={toneRgba(tone, 1)} stopOpacity={strength} />
          <Stop offset="0.55" stopColor={toneRgba(tone, 1)} stopOpacity={strength * 0.37} />
          <Stop offset="1" stopColor={toneRgba(tone, 1)} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Circle cx="50%" cy="50%" r="50%" fill={`url(#${id})`} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  layer: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
  glow: { position: "absolute" },
  ring: { borderWidth: 2 },
  center: { alignItems: "center", justifyContent: "center" },
  sheen: { position: "absolute" },
});
