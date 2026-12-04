import React from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../theme/colors";
import { shadow } from "../../theme/spacing";

type IconName = keyof typeof Ionicons.glyphMap;

interface Props {
  label: string;
  onPress: () => void;
  icon?: IconName;
  /**
   * "primary" = the page's one main action (blue, with its own shadow);
   * "tint" = a lighter blue action next to it; "secondary" = white.
   */
  kind?: "primary" | "secondary" | "tint" | "quiet";
  disabled?: boolean;
  accessibilityHint?: string;
  accessibilityRole?: "button" | "link";
  style?: StyleProp<ViewStyle>;
}

/** The buttons of the web page: one blue main action, white ones for the rest. */
export function Button({
  label,
  onPress,
  icon,
  kind = "primary",
  disabled,
  accessibilityHint,
  accessibilityRole = "button",
  style,
}: Props) {
  const primary = kind === "primary";
  const fg = primary ? colors.textInverse : kind === "quiet" || kind === "tint" ? colors.accent : colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.base,
        primary ? styles.primary : kind === "quiet" ? styles.quiet : kind === "tint" ? styles.tint : styles.secondary,
        primary && pressed && styles.primaryPressed,
        kind === "tint" && pressed && styles.tintPressed,
        (kind === "secondary" || kind === "quiet") && pressed && styles.secondaryPressed,
        disabled && styles.disabled,
        style,
      ]}
    >
      {primary ? <View pointerEvents="none" style={styles.topLight} /> : null}
      {icon ? <Ionicons name={icon} size={19} color={fg} /> : null}
      <Text style={[styles.label, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 52,
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primary: { backgroundColor: colors.brand, ...shadow.action },
  primaryPressed: { backgroundColor: colors.brandStrong },
  // A line of light along the main action's top edge, as on the web.
  topLight: {
    position: "absolute",
    top: 0,
    left: 10,
    right: 10,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.24)",
  },
  secondary: { backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.borderStrong },
  quiet: { minHeight: 44, paddingVertical: 10 },
  tint: { backgroundColor: colors.accentDim, borderWidth: 1, borderColor: "#BBD7F3" },
  tintPressed: { backgroundColor: "#DCEBFA" },
  secondaryPressed: { backgroundColor: colors.surface },
  disabled: { opacity: 0.45 },
  label: { fontSize: 17, fontWeight: "700", letterSpacing: -0.1 },
});
