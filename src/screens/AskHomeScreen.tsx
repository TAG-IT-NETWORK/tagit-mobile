import React, { useCallback, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { AssetImage } from "../components/AssetImage";
import { Button } from "../components/design/Button";
import { Card } from "../components/design/Card";
import { TagGlyph } from "../components/design/TagGlyph";
import { Wash } from "../components/design/Wash";
import { ASK_COPY } from "../chat/copy";
import { checkedChoices, ownedChoices, type AskChoice } from "../chat/picker";
import { useHistory } from "../hooks/useHistory";
import { useOwnedAssets } from "../vault/useVault";
import { useWallet } from "../wallet/useWallet";
import { colors, tones, toneRgba } from "../theme/colors";
import { shadow } from "../theme/spacing";
import type { AskStackParamList, RootTabParamList } from "../navigation/types";

type Props = NativeStackScreenProps<AskStackParamList, "AskHome">;

/**
 * The Ask tab's first screen: what to ask about. An answer is only as good
 * as what the assistant can see, so the tab no longer opens on an empty chat
 * about nothing: it offers the items just checked on this phone and the
 * items its owner holds, and a general question last.
 */
export function AskHomeScreen({ navigation }: Props) {
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const { records, refresh } = useHistory();
  const { activeAddress } = useWallet();
  const { assets } = useOwnedAssets(activeAddress);

  // The history is written on the Tap tab; read it again each time Ask shows.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const checked = useMemo(() => checkedChoices(records, new Date()), [records]);
  const owned = useMemo(
    () => ownedChoices(assets, new Set(checked.map((c) => c.record))),
    [assets, checked],
  );
  const open = (record?: string) => navigation.navigate("Chat", record ? { assetTokenId: record } : undefined);
  const nothing = checked.length === 0 && owned.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <Wash tone="brand" height={300} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.badge}>
            <Ionicons name="sparkles" size={26} color={colors.textInverse} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {ASK_COPY.pickTitle}
          </Text>
          <Text style={styles.line}>{ASK_COPY.pickLine}</Text>
        </View>

        {nothing ? (
          <Card innerStyle={styles.empty}>
            <View style={styles.emptyRing}>
              <TagGlyph size={40} color={colors.text} />
            </View>
            <Text style={styles.emptyTitle}>{ASK_COPY.emptyTitle}</Text>
            <Text style={styles.emptyLine}>{ASK_COPY.emptyLine}</Text>
            <Button
              label={ASK_COPY.emptyAction}
              onPress={() => tabs.navigate("Tap", { screen: "Home" })}
              style={styles.emptyButton}
            />
          </Card>
        ) : null}

        {checked.length > 0 ? <Group title={ASK_COPY.justChecked} choices={checked} onOpen={open} /> : null}
        {owned.length > 0 ? <Group title={ASK_COPY.yourItems} choices={owned} onOpen={open} /> : null}

        <Card>
        <Pressable
          onPress={() => open()}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <View style={[styles.thumb, styles.generalIcon]}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={colors.accent} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>{ASK_COPY.general}</Text>
            <Text style={styles.rowSub}>{ASK_COPY.generalLine}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

function Group({ title, choices, onOpen }: { title: string; choices: AskChoice[]; onOpen: (record: string) => void }) {
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">
        {title}
      </Text>
      <Card>
        {choices.map((c, i) => (
          <Pressable
            key={`${c.source}-${c.record}`}
            onPress={() => onOpen(c.record)}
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
  group: { gap: 8 },
  groupTitle: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6, paddingHorizontal: 4 },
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
  thumbImage: { width: "100%", height: "100%" },
  toneDot: { position: "absolute", right: 4, bottom: 4, width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.bg },
  generalIcon: { backgroundColor: colors.accentDim },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowSub: { fontSize: 14, color: colors.textMuted },
  empty: { alignItems: "center", padding: 24, gap: 8 },
  emptyRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 6,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  emptyLine: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
  emptyButton: { alignSelf: "stretch", marginTop: 10 },
});
