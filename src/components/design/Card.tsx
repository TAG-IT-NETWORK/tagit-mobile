import React, { type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "../../theme/colors";
import { shadow } from "../../theme/spacing";

/**
 * A bordered card just above the page, rows inside separated by hairlines
 * (the web page's Card). The shadow and the clip are two views: on iOS a view
 * that clips its content cannot also cast a shadow.
 */
export function Card({ children, style, innerStyle }: { children: ReactNode; style?: StyleProp<ViewStyle>; innerStyle?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.shadow, style]}>
      <View style={[styles.inner, innerStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: 18, backgroundColor: colors.bg, ...shadow.card },
  inner: { borderRadius: 18, borderWidth: 1, borderColor: colors.border, overflow: "hidden", backgroundColor: colors.bg },
});
