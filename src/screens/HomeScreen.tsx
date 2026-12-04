import React, { useCallback, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { haptic } from "../settings/haptic";
import { ErrorBanner } from "../components/ErrorBanner";
import { Button } from "../components/design/Button";
import { Card } from "../components/design/Card";
import { MiniSeal, glyphForTone } from "../components/design/MiniSeal";
import { ScanRing, type RingMode } from "../components/design/ScanRing";
import { Wash } from "../components/design/Wash";
import { timeAgo } from "../chat/picker";
import { useHistory } from "../hooks/useHistory";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useVerify } from "../hooks/useVerify";
import { APP_COPY } from "../tap/copy";
import { historyWords } from "../tap/history-record";
import { colors, tones } from "../theme/colors";
import { radius, spacing, fontSize } from "../theme/spacing";
import type { RootStackParamList } from "../navigation/types";

type Nav = NativeStackNavigationProp<RootStackParamList, "Home">;

const RECENT_SHOWN = 3;

/**
 * The Tap tab: check a product. One thing to do, in the middle: the ring.
 * Pressing it (or the button under it) starts reading; the moment a tag is
 * read the result screen opens and runs the check there (TAP-T11). Under it,
 * the last few checks made on this phone.
 */
export function HomeScreen() {
  const nav = useNavigation<Nav>();
  const { phase, nfcStatus, error, startScan, cancel, reset } = useVerify();
  const { records, refresh } = useHistory();
  const reducedMotion = useReducedMotion();

  const [tokenInput, setTokenInput] = useState("");
  const [demoMode, setDemoMode] = useState(false);

  // A check just made is in the history when the user comes back here.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const reading = phase === "scanning";
  const noReader = nfcStatus === "unsupported" && !demoMode;

  const start = useCallback(() => {
    haptic.impact(Haptics.ImpactFeedbackStyle.Medium);
    if (reading) {
      cancel();
      return;
    }
    if (demoMode) {
      // Developer demo: no tag is involved, so no check is claimed. The result
      // screen shows what the brand's record says about this number.
      nav.navigate("Result", { check: { kind: "record", record: tokenInput.trim() || "1" } });
      return;
    }
    // The result screen opens the moment the tag is read; the check runs there.
    void startScan().then((sun) => {
      if (sun) nav.navigate("Result", { check: { kind: "tag", sun } });
    });
  }, [reading, demoMode, tokenInput, cancel, startScan, nav]);

  const mode: RingMode = noReader ? "off" : reading ? "reading" : "idle";
  const recent = records.slice(0, RECENT_SHOWN);
  const now = new Date();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <Wash tone="brand" height={420} />
      <SafeAreaView style={styles.safe} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.header}>
            <Image source={require("../../assets/icon.png")} style={styles.mark} accessibilityIgnoresInvertColors />
            <Text style={styles.headerLabel}>{APP_COPY.homeLabel}</Text>
          </View>

          <View style={styles.hero}>
            <ScanRing
              mode={mode}
              onPress={start}
              reducedMotion={reducedMotion}
              accessibilityLabel={reading ? APP_COPY.homeCancel : APP_COPY.homeStart}
            />
            <Text style={styles.title} accessibilityRole="header">
              {APP_COPY.homeTitle}
            </Text>
            <Text style={styles.line} accessibilityLiveRegion="polite">
              {noReader ? APP_COPY.homeNoReader : reading ? APP_COPY.homeLineReading : APP_COPY.homeLine}
            </Text>
            <Button
              label={reading ? APP_COPY.homeCancel : APP_COPY.homeStart}
              kind={reading ? "secondary" : "primary"}
              onPress={start}
              disabled={noReader}
              style={styles.cta}
            />
          </View>

          {error ? <ErrorBanner message={error} onDismiss={reset} /> : null}

          <View style={styles.recent}>
            <View style={styles.recentHead}>
              <Text style={styles.recentTitle} accessibilityRole="header">
                {APP_COPY.recentTitle}
              </Text>
              {records.length > 0 ? (
                <Pressable onPress={() => nav.navigate("History")} hitSlop={8} accessibilityRole="link">
                  <Text style={styles.link}>{APP_COPY.recentAll}</Text>
                </Pressable>
              ) : null}
            </View>
            <Card>
              {recent.length === 0 ? (
                <Text style={styles.recentEmpty}>{APP_COPY.recentEmpty}</Text>
              ) : (
                recent.map((r, i) => {
                  const tone = r.tone ?? (r.verified ? "ok" : "neutral");
                  return (
                    <Pressable
                      key={r.id}
                      onPress={() => nav.navigate("History")}
                      style={({ pressed }) => [styles.row, i > 0 && styles.rowBorder, pressed && styles.pressed]}
                      accessibilityRole="button"
                    >
                      <MiniSeal tone={tone} glyph={glyphForTone(tone)} />
                      <View style={styles.rowText}>
                        <Text style={[styles.rowTitle, { color: tones[tone].text }]} numberOfLines={1}>
                          {historyWords(r)}
                        </Text>
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {[r.productName, timeAgo(r.timestamp, now)].filter(Boolean).join(" · ")}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                    </Pressable>
                  );
                })
              )}
            </Card>
          </View>

          {/* Developer-only: look a record up by number, without a tag. Hidden
              in release builds. */}
          {__DEV__ && (
            <View style={styles.dev}>
              <Text style={styles.inputLabel}>Record number (dev demo)</Text>
              <TextInput
                style={styles.input}
                value={tokenInput}
                onChangeText={setTokenInput}
                placeholder="e.g. 1"
                placeholderTextColor={colors.textMuted}
                keyboardType="number-pad"
                returnKeyType="done"
              />
              <View style={styles.toggleRow}>
                <View style={styles.toggleText}>
                  <Text style={styles.toggleLabel}>Demo Mode (dev)</Text>
                  <Text style={styles.toggleDesc}>Look up a record by number, without a tag</Text>
                </View>
                <Switch
                  value={demoMode}
                  onValueChange={setDemoMode}
                  trackColor={{ false: colors.border, true: colors.brand }}
                  thumbColor={colors.bg}
                />
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  safe: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 32, gap: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingTop: 12,
    paddingBottom: 4,
  },
  mark: { width: 28, height: 28, borderRadius: 7, borderWidth: 1, borderColor: colors.border },
  headerLabel: { fontSize: 15, fontWeight: "600", color: colors.textSecondary },
  hero: { alignItems: "center", paddingHorizontal: 8 },
  title: {
    marginTop: 4,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.6,
    color: colors.text,
    textAlign: "center",
  },
  line: {
    marginTop: 6,
    fontSize: 16,
    lineHeight: 24,
    color: colors.textSecondary,
    textAlign: "center",
    maxWidth: 320,
    minHeight: 48,
  },
  cta: { alignSelf: "stretch", marginTop: 18 },
  recent: { gap: 8 },
  recentHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  recentTitle: { fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  link: { fontSize: 15, fontWeight: "700", color: colors.accent },
  recentEmpty: { padding: 16, fontSize: 15, color: colors.textMuted, textAlign: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, minHeight: 60 },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surface },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: "700" },
  rowSub: { fontSize: 14, color: colors.textMuted },
  dev: { gap: spacing.sm },
  inputLabel: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: fontSize.md,
    color: colors.text,
  },
  toggleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  toggleText: { flex: 1, paddingRight: spacing.sm },
  toggleLabel: { fontSize: fontSize.md, color: colors.text, fontWeight: "600" },
  toggleDesc: { fontSize: fontSize.xs, color: colors.textMuted, marginTop: 2 },
});
