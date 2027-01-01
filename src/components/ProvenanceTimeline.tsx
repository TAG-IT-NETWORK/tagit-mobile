import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { spacing, fontSize } from "../theme/spacing";
import { formatTimestamp } from "../config/constants";
import type { HistoryLine } from "../vault/history";

const ICONS: Record<HistoryLine["icon"], keyof typeof Ionicons.glyphMap> = {
  registered: "sparkles",
  tag: "link",
  released: "pricetag",
  owned: "person",
  reported: "alert",
  retired: "leaf",
  moved: "arrow-forward",
  other: "ellipse",
};

/** When a line happened, in words. */
export const historyWhen = (line: Pick<HistoryLine, "timestamp">): string =>
  line.timestamp ? formatTimestamp(line.timestamp) : "Date not recorded";

/** Vertical history of an item (oldest → newest). */
export function ProvenanceTimeline({ lines }: { lines: readonly HistoryLine[] }) {
  if (lines.length === 0) {
    return <Text style={styles.empty}>No history available yet.</Text>;
  }
  return (
    <View>
      {lines.map((line, i) => (
        <View key={line.key} style={styles.row}>
          <View style={styles.gutter}>
            <View style={styles.dot}>
              <Ionicons name={ICONS[line.icon]} size={16} color={colors.textInverse} />
            </View>
            {i < lines.length - 1 && <View style={styles.line} />}
          </View>
          <View style={styles.body}>
            <Text style={styles.label}>{line.text}</Text>
            <Text style={styles.meta}>{historyWhen(line)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { color: colors.textMuted, fontSize: fontSize.sm, fontStyle: "italic" },
  row: { flexDirection: "row" },
  gutter: { width: 32, alignItems: "center" },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryDim,
    alignItems: "center",
    justifyContent: "center",
  },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  body: { flex: 1, paddingBottom: spacing.lg, paddingLeft: spacing.sm },
  label: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
  meta: { color: colors.textMuted, fontSize: fontSize.sm, marginTop: 2 },
});
