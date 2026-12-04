import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { WEB_COPY } from "../../tap/copy";
import { colors } from "../../theme/colors";
import { TagGlyph } from "./TagGlyph";

/** Where the ring sits: its top edge, from the top of the frame. */
export const FRAME_TOP = 48;
/** The ring's size, as on the web page. */
export const RING_SIZE = 132;

export type StepState = "waiting" | "active" | "done";

/**
 * The "Checking your product…" frame, as on the web page (checking.tsx): a
 * ring with the tag symbol that spins while the check runs, the headline, a
 * line about how long it takes, and the three steps, each ticked only once
 * its work has really finished.
 *
 * `headOpacity` belongs to the screen: when the answer lands the ring and
 * the headline give way to the verdict, which arrives where the ring was.
 */
export function CheckingFrame({
  steps,
  slow,
  reducedMotion,
  headOpacity,
  style,
}: {
  steps: [StepState, StepState, StepState];
  slow: boolean;
  reducedMotion: boolean;
  headOpacity?: Animated.Value | Animated.AnimatedInterpolation<number>;
  style?: StyleProp<ViewStyle>;
}) {
  const spin = useSpin(1000, reducedMotion);

  return (
    <View style={[styles.frame, style]} accessibilityLiveRegion="polite">
      <Animated.View style={[styles.ring, headOpacity ? { opacity: headOpacity } : null]}>
        <Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
          <Circle cx={66} cy={66} r={58} stroke={colors.border} strokeWidth={8} fill="none" />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin }] }]}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={66}
              cy={66}
              r={58}
              stroke={colors.brand}
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={[104, 261]}
              fill="none"
            />
          </Svg>
        </Animated.View>
        <View style={[StyleSheet.absoluteFill, styles.center]}>
          <TagGlyph size={52} color={colors.text} />
        </View>
      </Animated.View>

      <Animated.View style={[styles.head, headOpacity ? { opacity: headOpacity } : null]}>
        <Text style={styles.title} accessibilityRole="header">
          {WEB_COPY.checking.title}
        </Text>
        <Text style={styles.wait}>{slow ? WEB_COPY.checking.slow : WEB_COPY.checking.usual}</Text>
      </Animated.View>

      <View style={styles.steps}>
        {WEB_COPY.checking.steps.map((label, i) => (
          <View key={label} style={[styles.step, i > 0 && styles.stepBorder]}>
            <StepDot state={steps[i]!} reducedMotion={reducedMotion} />
            <Text
              style={[styles.stepText, steps[i] !== "waiting" && styles.stepTextOn]}
              accessibilityLabel={`${label}, ${steps[i] === "done" ? "done" : steps[i] === "active" ? "in progress" : "not started"}`}
            >
              {label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** One row's dot: empty, spinning, or ticked (the tick pops in once). */
function StepDot({ state, reducedMotion }: { state: StepState; reducedMotion: boolean }) {
  const spin = useSpin(800, reducedMotion || state !== "active");
  const pop = useRef(new Animated.Value(state === "done" ? 1 : 0)).current;

  useEffect(() => {
    if (state !== "done") {
      pop.setValue(0);
      return;
    }
    if (reducedMotion) {
      pop.setValue(1);
      return;
    }
    Animated.timing(pop, {
      toValue: 1,
      duration: 220,
      easing: Easing.bezier(0.2, 0.9, 0.3, 1.3),
      useNativeDriver: true,
    }).start();
  }, [state, reducedMotion, pop]);

  return (
    <View style={styles.dot}>
      <View style={styles.dotRing} />
      {state === "active" ? (
        <Animated.View style={[styles.dotSpin, { transform: [{ rotate: spin }] }]} />
      ) : null}
      {state === "done" ? (
        <Animated.View
          style={[
            styles.tick,
            { opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] },
          ]}
        >
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Path d="M5 12.5 10 17.5 19 7" stroke="#FFFFFF" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A turning angle, one turn per `ms`; still when `off`. */
function useSpin(ms: number, off: boolean) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (off) {
      value.stopAnimation();
      value.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [ms, off, value]);
  return value.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] });
}

const styles = StyleSheet.create({
  frame: {
    alignItems: "center",
    paddingTop: FRAME_TOP,
    paddingHorizontal: 24,
    backgroundColor: colors.bg,
  },
  ring: { width: RING_SIZE, height: RING_SIZE },
  center: { alignItems: "center", justifyContent: "center" },
  head: { alignItems: "center", marginTop: 28 },
  title: { fontSize: 24, lineHeight: 30, fontWeight: "700", color: colors.text, textAlign: "center" },
  wait: { marginTop: 6, fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
  steps: {
    alignSelf: "stretch",
    maxWidth: 372,
    width: "100%",
    marginTop: 28,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    backgroundColor: colors.bg,
  },
  step: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  stepBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  stepText: { fontSize: 15, lineHeight: 22, color: colors.textMuted, flexShrink: 1 },
  stepTextOn: { color: colors.text },
  dot: { width: 24, height: 24 },
  dotRing: { ...StyleSheet.absoluteFillObject, borderRadius: 12, borderWidth: 2, borderColor: colors.field },
  dotSpin: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "transparent",
    borderTopColor: colors.brand,
  },
  tick: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
    backgroundColor: colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
});
