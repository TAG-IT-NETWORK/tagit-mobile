/**
 * A titled list of items to pick from (just checked on this phone, or owned),
 * used by Ask and by the agents. Rows come from src/chat/picker.ts.
 */
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { AssetImage } from "./AssetImage";
import { Card } from "./design/Card";
import { TagGlyph } from "./design/TagGlyph";
import type { AskChoice } from "../chat/picker";
import { colors, tones } from "../theme/colors";

export function ItemChoices({
  title,
  choices,
  onOpen,
}: {
  title: string;
  choices: AskChoice[];
  onOpen: (choice: AskChoice) => void;
}) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      <Card>
        {choices.map((c, i) => (
          <Pressable
            key={`${c.source}-${c.record}`}
            onPress={() => onOpen(c)}
            style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`${c.title}. ${c.subtitle}`}
          >
            <View style={[styles.thumb, c.tone ? { backgroundColor: tones[c.tone].bg } : null]}>
              {c.image ? (
                <AssetImage uri={c.image} recyclingKey={c.record} style={styles.thumbImage} fallbackIconSize={22} />
              ) : (
                <TagGlyph size={24} color={c.tone ? tones[c.tone].text : colors.textMuted} strokeWidth={3.6} />
              )}
              {c.tone ? <View style={[styles.toneDot, { backgroundColor: tones[c.tone].sealA }]} /> : null}
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle} numberOfLines={1}>
                {c.title}
              </Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {c.subtitle}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </Card>
    </View>
  );
}

/** Row styles shared with screens that add their own rows to a list card. */
export const itemRowStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 64 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surface },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowSub: { fontSize: 14, color: colors.textMuted },
});

const styles = StyleSheet.create({
  ...itemRowStyles,
  group: { gap: 8 },
  groupTitle: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, paddingHorizontal: 4 },
  thumbImage: { width: "100%", height: "100%" },
  toneDot: { position: "absolute", right: 4, bottom: 4, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.bg },
});
