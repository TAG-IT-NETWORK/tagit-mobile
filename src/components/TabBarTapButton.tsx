import React, { useRef } from "react";
import {
  Pressable,
  View,
  Animated,
  StyleSheet,
  type GestureResponderEvent,
} from "react-native";
import { TagGlyph } from "./design/TagGlyph";
import { colors } from "../theme/colors";
import { shadow } from "../theme/spacing";

interface Props {
  onPress?: (e: GestureResponderEvent) => void;
  focused: boolean;
}

/**
 * The centre "Tap" button: the tag symbol on the brand's blue, floating
 * above the tab bar with the main action's shadow (the web page's `action`).
 * Springs down on press.
 */
export function TabBarTapButton({ onPress, focused }: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const springTo = (to: number) =>
    Animated.spring(scale, { toValue: to, useNativeDriver: true, speed: 40, bounciness: 8 }).start();

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Animated.View style={{ transform: [{ scale }] }}>
        <Pressable
          onPress={onPress}
          onPressIn={() => springTo(0.88)}
          onPressOut={() => springTo(1)}
          accessibilityRole="button"
          accessibilityLabel="Check a product"
          accessibilityState={{ selected: focused }}
          style={[styles.button, focused && styles.buttonFocused]}
        >
          <TagGlyph size={34} color={colors.textInverse} strokeWidth={3.6} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const SIZE = 66;

const styles = StyleSheet.create({
  wrap: {
    top: -22,
    justifyContent: "center",
    alignItems: "center",
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    backgroundColor: colors.brand,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 4,
    borderColor: colors.bg,
    ...shadow.action,
  },
  buttonFocused: {
    backgroundColor: colors.brandStrong,
  },
});
