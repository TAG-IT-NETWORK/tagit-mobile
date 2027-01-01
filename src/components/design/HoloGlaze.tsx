import React, { useEffect, useRef, useState } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { LEAN_DEG, glazeBand } from "./glazeBand";

/** One pass of the glaze, and the pause before the next. */
const PASS_MS = 1100;
const PAUSE_MS = 250;

/**
 * A holographic glaze that passes over what it is placed in, like light over
 * a security foil, while something loads. Decoration only: it takes no
 * touches and is not read out. Put it last in a view that clips its content.
 *
 * When `active` ends, the pass under way is finished and no other starts, so
 * it never stops halfway. With less motion asked for, nothing is drawn.
 */
export function HoloGlaze({ active, reducedMotion }: { active: boolean; reducedMotion: boolean }) {
  const [box, setBox] = useState<{ width: number; height: number } | null>(null);
  const measured = box !== null;
  const [running, setRunning] = useState(active);
  const wanted = useRef(active);
  wanted.current = active;
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (active) setRunning(true);
  }, [active]);

  useEffect(() => {
    if (!running || reducedMotion || !measured) return;
    let alive = true;
    const pass = () => {
      x.setValue(0);
      Animated.sequence([
        Animated.timing(x, { toValue: 1, duration: PASS_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.delay(PAUSE_MS),
      ]).start(({ finished }) => {
        if (!alive || !finished) return;
        if (wanted.current) pass();
        else setRunning(false);
      });
    };
    pass();
    return () => {
      alive = false;
      x.stopAnimation();
    };
  }, [running, reducedMotion, measured, x]);

  if (reducedMotion || !running) return null;
  const { band, length, top, from, to } = glazeBand(box?.width ?? 0, box?.height ?? 0);
  return (
    <View
      pointerEvents="none"
      style={styles.fill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBox(width > 0 && height > 0 ? { width, height } : null);
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[
          styles.band,
          {
            width: band,
            height: length,
            top,
            // Out of sight until the box is measured.
            opacity: measured ? 1 : 0,
            transform: [
              { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [from, to] }) },
              { rotate: `${LEAN_DEG}deg` },
            ],
          },
        ]}
      >
        <Svg width="100%" height="100%" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="holo" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#8FE7FF" stopOpacity={0} />
              <Stop offset="0.25" stopColor="#8FE7FF" stopOpacity={0.38} />
              <Stop offset="0.45" stopColor="#9DB4FF" stopOpacity={0.42} />
              <Stop offset="0.6" stopColor="#E3B5FF" stopOpacity={0.4} />
              <Stop offset="0.78" stopColor="#B6F5DC" stopOpacity={0.32} />
              <Stop offset="1" stopColor="#B6F5DC" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#holo)" />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  band: { position: "absolute", left: 0 },
});
