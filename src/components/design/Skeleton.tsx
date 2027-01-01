import React from "react";
import { StyleSheet, View, type DimensionValue } from "react-native";
import { colors } from "../../theme/colors";
import { radius } from "../../theme/spacing";
import { HoloGlaze } from "./HoloGlaze";

/** The place of something that is still loading, with the glaze passing over it. */
export function Skeleton({
  width = "100%",
  height,
  round = radius.sm,
  reducedMotion,
}: {
  width?: DimensionValue;
  height: number;
  round?: number;
  reducedMotion: boolean;
}) {
  return (
    <View style={[styles.block, { width, height, borderRadius: round }]}>
      <HoloGlaze active reducedMotion={reducedMotion} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { backgroundColor: colors.surfaceLight, overflow: "hidden" },
});
