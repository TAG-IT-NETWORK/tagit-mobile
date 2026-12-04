import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { Card } from "../components/design/Card";
import { Wash } from "../components/design/Wash";
import { itemRowStyles } from "../components/ItemChoices";
import { AGENTS, AGENTS_COPY } from "../agents/helpers";
import { colors, toneRgba } from "../theme/colors";
import { shadow } from "../theme/spacing";
import type { AgentsStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<AgentsStackParamList, "AgentsHome">;

/**
 * The Agents tab: five helpers for life after the sale (src/agents/helpers).
 * The developer directory of the network's back-end agents moved to
 * Profile → Developer info.
 */
export function AgentsHomeScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Wash tone="brand" height={280} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.badge}>
            <Ionicons name="people" size={26} color={colors.textInverse} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {AGENTS_COPY.title}
          </Text>
          <Text style={styles.line}>{AGENTS_COPY.line}</Text>
        </View>

        <Card>
          {AGENTS.map((a, i) => (
            <Pressable
              key={a.id}
              onPress={() => navigation.navigate("Agent", { agent: a.id })}
              style={({ pressed }) => [itemRowStyles.row, i > 0 && itemRowStyles.rowBorder, pressed && itemRowStyles.pressed]}
              accessibilityRole="button"
              accessibilityLabel={`${a.name}. ${a.line}`}
            >
              <View style={[itemRowStyles.thumb, styles.icon]}>
                <Ionicons name={a.icon} size={22} color={colors.accent} />
              </View>
              <View style={itemRowStyles.rowText}>
                <Text style={itemRowStyles.rowTitle}>{a.name}</Text>
                <Text style={itemRowStyles.rowSub} numberOfLines={1}>
                  {a.line}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 20 },
  hero: { alignItems: "center", paddingTop: 28, paddingHorizontal: 8 },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    ...shadow.action,
    borderWidth: 6,
    borderColor: toneRgba("brand", 0.12),
  },
  title: {
    marginTop: 16,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.text,
    textAlign: "center",
  },
  line: { marginTop: 6, fontSize: 16, lineHeight: 23, color: colors.textSecondary, textAlign: "center", maxWidth: 340 },
  icon: { backgroundColor: colors.accentDim },
});
