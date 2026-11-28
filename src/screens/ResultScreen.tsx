import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { AssetImage } from "../components/AssetImage";
import { API_KEY, API_URL, ASK_KEY, VERIFIER_URL } from "../config/env";
import { askAuthHeaders } from "../services/ask-request";
import { addToHistory } from "../services/history";
import { checkTag, checkoutUrl, loadListing, lookUpRecord, type CheckDeps } from "../tap/check";
import { APP_COPY, type Tone } from "../tap/copy";
import { historyRecordOf } from "../tap/history-record";
import { isAuthentic, listingNeededFor, withListing, type TapOutcome } from "../tap/outcome";
import { checkingView, resultView, type ViewSection } from "../tap/view";
import { colors } from "../theme/colors";
import { fontSize, radius, spacing } from "../theme/spacing";
import { resultThumbUri } from "../vault/display";
import type { RootStackParamList } from "../navigation/types";

type ResultNav = NativeStackNavigationProp<RootStackParamList, "Result">;
type ResultRoute = RouteProp<RootStackParamList, "Result">;

const TONE: Record<Tone, { fg: string; bg: string; icon: keyof typeof Ionicons.glyphMap }> = {
  ok: { fg: colors.success, bg: colors.successDim, icon: "checkmark-circle" },
  warn: { fg: colors.warning, bg: colors.warningDim, icon: "alert-circle" },
  bad: { fg: colors.error, bg: colors.errorDim, icon: "close-circle" },
  neutral: { fg: colors.textSecondary, bg: colors.surface, icon: "information-circle" },
};

/**
 * The result of a product check (TAP-T11).
 *
 * The screen opens the moment a tag is read and runs the check itself, so the
 * shopper sees "Checking your product…" here instead of waiting on the tap
 * screen. What it shows for each outcome is decided by `resultView` (pure and
 * snapshot-tested); this component only lays that out.
 */
export function ResultScreen() {
  const nav = useNavigation<ResultNav>();
  const route = useRoute<ResultRoute>();
  const { check } = route.params;

  const [outcome, setOutcome] = useState<TapOutcome | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [detailsPending, setDetailsPending] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [buyProblem, setBuyProblem] = useState(false);
  // The check this screen has started. A re-render must never send a second
  // check for one tap; a NEW tap arriving on this same screen (a tap link
  // opened while a result is showing, TAP-T12) starts afresh.
  const startedFor = useRef<unknown>(null);
  const runNumber = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (startedFor.current === check) return;
    startedFor.current = check;
    setOutcome(null);
    setRetrying(false);
    setDetailsPending(false);
    setDetailsOpen(false);
    setBuyProblem(false);
    // "Still the current check, on a screen that is still there." Kept in
    // refs, not in the effect's clean-up, so that an effect which is run,
    // cleaned up and run again for the same check does not strand its answer.
    const run = ++runNumber.current;
    const alive = () => mounted.current && runNumber.current === run;
    const startedAt = Date.now();
    const deps: CheckDeps = {
      fetch: (input, init) => fetch(input, init),
      verifierUrl: VERIFIER_URL,
      apiUrl: API_URL,
      appHeaders: askAuthHeaders(ASK_KEY, API_KEY),
      onRetry: () => {
        if (alive()) setRetrying(true);
      },
    };

    void (async () => {
      const first =
        check.kind === "tag" ? await checkTag(check.sun, deps) : await lookUpRecord(check.record, deps);
      if (!alive()) return;
      // A passed item may still turn out to be private: its product is held
      // back, on screen and in the history, until its record has answered.
      const record = listingNeededFor(first);
      setDetailsPending(record !== null);
      setOutcome(first);
      Haptics.notificationAsync(
        isAuthentic(first)
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning,
      ).catch(() => {});

      // The history line is written on the side: the result never waits for
      // it. It is written from the FINAL outcome, so the name of an item whose
      // owner keeps it private is never saved to this phone.
      const save = (final: TapOutcome) =>
        void addToHistory(
          historyRecordOf(final, check.kind === "tag" ? check.sun : null, new Date(), Date.now() - startedAt),
        ).catch(() => {});

      // Whether a passed, new or owned item is for sale or private comes from
      // its record, asked for after the verdict is already on screen.
      if (record === null) {
        save(first);
        return;
      }
      const refined = withListing(first, await loadListing(record, deps));
      save(refined);
      if (alive()) {
        setOutcome(refined);
        setDetailsPending(false);
      }
    })();
  }, [check]);

  const view = useMemo(
    () => (outcome ? resultView(outcome, { detailsPending }) : null),
    [outcome, detailsPending],
  );

  if (!view) {
    const checking = checkingView(retrying);
    return (
      <SafeAreaView style={styles.container} edges={["bottom"]}>
        <View style={styles.checking} accessibilityLiveRegion="polite">
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.checkingTitle} accessibilityRole="header">
            {checking.title}
          </Text>
          <Text style={styles.checkingLine}>{checking.line}</Text>
          <View style={styles.steps}>
            {checking.steps.map((step, i) => (
              <View key={step} style={styles.stepRow}>
                <Ionicons
                  name={i === 0 ? "checkmark-circle" : "ellipse-outline"}
                  size={18}
                  color={i === 0 ? colors.success : colors.textMuted}
                />
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const tone = TONE[view.tone];
  const openCheckout = () => {
    const url = view.buy ? checkoutUrl(VERIFIER_URL, view.buy.record) : null;
    setBuyProblem(false);
    if (!url) {
      setBuyProblem(true);
      return;
    }
    Linking.openURL(url).catch(() => setBuyProblem(true));
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {view.notice ? <Text style={styles.notice}>{view.notice}</Text> : null}

        {/* The verdict */}
        <View
          style={[styles.verdict, { backgroundColor: tone.bg, borderColor: tone.fg }]}
          accessible
          accessibilityRole="summary"
          accessibilityLabel={`${view.headline}. ${view.line}.`}
        >
          <Ionicons name={tone.icon} size={32} color={tone.fg} />
          <View style={styles.verdictText}>
            <Text style={[styles.headline, { color: tone.fg }]}>{view.headline}</Text>
            <Text style={styles.line}>{view.line}</Text>
          </View>
        </View>
        {view.note ? <Text style={styles.note}>{view.note}</Text> : null}

        {/* The product */}
        {view.product ? (
          <View style={styles.productCard}>
            <View style={styles.productThumbWrap}>
              <AssetImage
                uri={resultThumbUri(view.product.image ?? undefined)}
                recyclingKey={outcome?.record ?? "product"}
                style={styles.productThumb}
                fallbackIconSize={28}
              />
            </View>
            <View style={styles.productInfo}>
              <Text style={styles.productName} numberOfLines={3}>
                {view.product.name}
              </Text>
              {view.product.brand ? (
                <Text style={styles.productBrand} numberOfLines={1}>
                  {view.product.brand}
                </Text>
              ) : null}
              {view.chips.length > 0 ? (
                <View style={styles.chips}>
                  {view.chips.map((chip) => (
                    <View key={chip} style={styles.chip}>
                      <Text style={styles.chipText}>{chip}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
        {view.productNote ? <Text style={styles.note}>{view.productNote}</Text> : null}

        {/* Price and Buy now: opens the web checkout */}
        {view.buy ? (
          <View style={styles.buyBlock}>
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={openCheckout}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityHint={view.buy.hint}
            >
              <Text style={styles.primaryBtnText}>{view.buy.label}</Text>
            </TouchableOpacity>
            <Text style={styles.hint}>{buyProblem ? APP_COPY.buyCouldNotOpen : view.buy.hint}</Text>
          </View>
        ) : null}

        {/* What it means, what to do */}
        {view.sections.map((section, i) => (
          <Section key={`${section.title ?? "s"}-${i}`} section={section} />
        ))}

        {/* Technical details: closed until asked for */}
        <View style={styles.drawer}>
          <TouchableOpacity
            style={styles.drawerHead}
            onPress={() => setDetailsOpen((open) => !open)}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityState={{ expanded: detailsOpen }}
          >
            <Text style={styles.drawerTitle}>{view.technical.title}</Text>
            <Ionicons
              name={detailsOpen ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
          {detailsOpen
            ? view.technical.rows.map((row) => (
                <View key={row.label} style={styles.drawerRow}>
                  <Text style={styles.drawerLabel}>{row.label}</Text>
                  <Text style={styles.drawerValue} selectable>
                    {row.value}
                  </Text>
                </View>
              ))
            : null}
        </View>

        <TouchableOpacity
          style={view.buy ? styles.secondaryBtn : styles.primaryBtn}
          onPress={() => nav.goBack()}
          activeOpacity={0.7}
          accessibilityRole="button"
        >
          <Text style={view.buy ? styles.secondaryBtnText : styles.primaryBtnText}>
            {view.action}
          </Text>
        </TouchableOpacity>

        <Text style={styles.footer}>{view.footer}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ section }: { section: ViewSection }) {
  return (
    <View style={styles.section}>
      {section.title ? (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      ) : null}
      {section.items.map((item, i) => (
        <View key={`${item.body}-${i}`} style={styles.sectionItem}>
          {section.style === "steps" ? <Text style={styles.stepNumber}>{i + 1}.</Text> : null}
          <View style={styles.sectionItemText}>
            {item.title ? <Text style={styles.itemTitle}>{item.title}</Text> : null}
            <Text style={styles.itemBody}>{item.body}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  checking: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.md },
  checkingTitle: { color: colors.text, fontSize: fontSize.lg, fontWeight: "700", textAlign: "center" },
  checkingLine: { color: colors.textSecondary, fontSize: fontSize.sm, textAlign: "center" },
  steps: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.md },
  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  stepText: { color: colors.text, fontSize: fontSize.sm },
  notice: { color: colors.textSecondary, fontSize: fontSize.xs, fontWeight: "600" },
  verdict: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  verdictText: { flex: 1, gap: 2 },
  headline: { fontSize: fontSize.lg, fontWeight: "700" },
  line: { color: colors.text, fontSize: fontSize.sm },
  note: { color: colors.textSecondary, fontSize: fontSize.sm },
  productCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  productThumbWrap: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceLight,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  productThumb: { width: "100%", height: "100%" },
  productInfo: { flex: 1, gap: 2 },
  productName: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  productBrand: { color: colors.textSecondary, fontSize: fontSize.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xs },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  chipText: { color: colors.textSecondary, fontSize: fontSize.xs, fontWeight: "600" },
  buyBlock: { gap: spacing.xs },
  hint: { color: colors.textMuted, fontSize: fontSize.xs, textAlign: "center" },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  sectionItem: { flexDirection: "row", gap: spacing.sm },
  sectionItemText: { flex: 1, gap: 2 },
  stepNumber: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: "700", width: 20 },
  itemTitle: { color: colors.text, fontSize: fontSize.sm, fontWeight: "600" },
  itemBody: { color: colors.textSecondary, fontSize: fontSize.sm },
  drawer: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  drawerHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
  },
  drawerTitle: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: "600" },
  drawerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  drawerLabel: { color: colors.textSecondary, fontSize: fontSize.xs, flexShrink: 1 },
  drawerValue: { color: colors.text, fontSize: fontSize.xs, flexShrink: 1, textAlign: "right" },
  primaryBtn: {
    backgroundColor: colors.primary,
    minHeight: 48,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: { color: colors.textInverse, fontSize: fontSize.md, fontWeight: "700" },
  secondaryBtn: {
    minHeight: 48,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
  footer: { color: colors.textMuted, fontSize: fontSize.xs, textAlign: "center", marginTop: spacing.sm },
});
