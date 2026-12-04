import React, { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import { colors, toneRgba } from "../../theme/colors";
import { TagGlyph } from "./TagGlyph";

export type RingMode = "idle" | "reading" | "off";

/**
 * The Tap tab's ring: the checking frame's ring, at rest. At rest it sends
 * out a slow ripple, like a tag being read; while the phone is reading the
 * blue arc turns, as it does on the web page while the check runs. "off" is
 * a phone that cannot read tags: grey, still.
 */
export function ScanRing({
  mode,
  onPress,
  size = 200,
  reducedMotion,
  accessibilityLabel,
}: {
  mode: RingMode;
  onPress: () => void;
  size?: number;
  reducedMotion: boolean;
  accessibilityLabel: string;
}) {
  const ripple = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;

  const moving = !reducedMotion && mode !== "off";
  const reading = mode === "reading";

  useEffect(() => {
    if (!moving) {
      ripple.setValue(0);
      return;
    }
    ripple.setValue(0);
    const loop = Animated.loop(
      Animated.timing(ripple, {
        toValue: 1,
        duration: reading ? 1400 : 2800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [moving, reading, ripple]);

  useEffect(() => {
    if (!reading || reducedMotion) {
      spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [reading, reducedMotion, spin]);

  const springTo = (to: number) =>
    Animated.spring(press, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 8 }).start();

  const wave = (offset: number) => {
    const p = Animated.modulo(Animated.add(ripple, offset), 1);
    return {
      opacity: p.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0] }),
      transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.42] }) }],
    };
  };

  const r = size / 2;
  const stroke = Math.round(size * 0.06);
  const inner = r - stroke / 2 - 2;
  const circumference = 2 * Math.PI * inner;
  const off = mode === "off";

  return (
    <View style={{ width: size * 1.5, height: size * 1.5, alignItems: "center", justifyContent: "center" }}>
      {/* A soft blue light behind the ring. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
        <Svg width={size * 1.5} height={size * 1.5}>
          <Defs>
            <RadialGradient id="scan-halo" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={toneRgba("brand", 1)} stopOpacity={off ? 0 : 0.2} />
              <Stop offset="0.6" stopColor={toneRgba("brand", 1)} stopOpacity={off ? 0 : 0.06} />
              <Stop offset="1" stopColor={toneRgba("brand", 1)} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="50%" cy="50%" r="50%" fill="url(#scan-halo)" />
        </Svg>
      </View>

      {moving ? (
        <>
          <Animated.View pointerEvents="none" style={[styles.wave, { width: size, height: size, borderRadius: r }, wave(0)]} />
          <Animated.View pointerEvents="none" style={[styles.wave, { width: size, height: size, borderRadius: r }, wave(0.5)]} />
        </>
      ) : null}

      <Animated.View style={{ transform: [{ scale: press }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={() => springTo(0.94)}
          onPressOut={() => springTo(1)}
          disabled={off}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ disabled: off, busy: reading }}
          style={[styles.disc, { width: size, height: size, borderRadius: r }]}
        >
          <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
            <Circle cx={r} cy={r} r={inner} stroke={colors.border} strokeWidth={stroke} fill="none" />
          </Svg>
          {reading ? (
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] },
              ]}
            >
              <Svg width={size} height={size}>
                <Circle
                  cx={r}
                  cy={r}
                  r={inner}
                  stroke={colors.brand}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={[circumference * 0.28, circumference]}
                  fill="none"
                />
              </Svg>
            </Animated.View>
          ) : null}
          <TagGlyph size={size * 0.42} color={off ? colors.field : reading ? colors.text : colors.brand} strokeWidth={3} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  wave: { position: "absolute", borderWidth: 2, borderColor: toneRgba("brand", 0.55) },
  disc: {
    backgroundColor: colors.bg,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#0B0F17",
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 },
    elevation: 6,
  },
});
