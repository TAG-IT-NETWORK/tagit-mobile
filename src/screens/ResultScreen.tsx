import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type NavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { haptic } from "../settings/haptic";
import { AssetImage } from "../components/AssetImage";
import { usePhotoRatio } from "../hooks/usePhotoRatio";
import { Button } from "../components/design/Button";
import { Card } from "../components/design/Card";
import { CheckingFrame, FRAME_TOP, RING_SIZE, type StepState } from "../components/design/CheckingFrame";
import { Seal } from "../components/design/Seal";
import { Wash } from "../components/design/Wash";
import { API_KEY, API_URL, ASK_KEY, VERIFIER_URL } from "../config/env";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { askAuthHeaders } from "../services/ask-request";
import { addToHistory } from "../services/history";
import { checkTag, checkoutUrl, loadListing, lookUpRecord, type CheckDeps } from "../tap/check";
import { fetchBrandPages } from "../after-sale/api";
import { BRAND_PAGE_COPY } from "../after-sale/copy";
import { afterSaleDeps } from "../after-sale/deps";
import { phoneValue } from "../after-sale/device";
import { freshTapOf, isSameTap, useFreshTap } from "../after-sale/fresh-tap";
import { BrandPages } from "../components/BrandPages";
import { APP_COPY } from "../tap/copy";
import { historyRecordOf } from "../tap/history-record";
import { isAuthentic, listingNeededFor, withListing, type TapOutcome } from "../tap/outcome";
import { resultView, stepsDoneFor, type ViewSection } from "../tap/view";
import { colors, tones, toneRgba } from "../theme/colors";
import { mediaVariantUrl } from "../vault/mapAsset";
import type { RootStackParamList, RootTabParamList } from "../navigation/types";

type ResultNav = NativeStackNavigationProp<RootStackParamList, "Result">;
type ResultRoute = RouteProp<RootStackParamList, "Result">;

// ── The wrap-up, as on the web page (stage.module.css) ─────────────────────
// After the answer lands: the remaining steps tick, the verdict arrives large
// where the ring was, holds, then settles into its place at the top while the
// rest of the page comes up under it. One clock drives all of it.

/** The checking frame stays at least this long, so it never flashes past. */
const MIN_ON_SCREEN_MS = 600;
/** When "This usually takes…" gives way to "Still checking…". */
const STILL_CHECKING_AFTER_MS = 4000;

const PACE = {
  full: { nextTick: 140, reveal: 220, leave: 920 },
  brisk: { nextTick: 70, reveal: 120, leave: 740 },
} as const;
const SETTLE_MS = 620;

// Where things sit, so the verdict can start in the ring's place. The seal's
// centre and the headline's top, in the page and in the frame:
const CONTENT_TOP = 8;
const HERO_TOP = 12;
const SEAL = 72;
const SEAL_BIG = RING_SIZE - 8; // the ring, less its stroke
const SEAL_DY = FRAME_TOP + RING_SIZE / 2 - (CONTENT_TOP + HERO_TOP + SEAL / 2);
const TITLE_DY = FRAME_TOP + RING_SIZE / 2 + SEAL_BIG / 2 + 24 - (CONTENT_TOP + HERO_TOP + SEAL + 14);

const SETTLE = Easing.bezier(0.22, 1, 0.36, 1);

type Stage = "checking" | "landing" | "done";

/**
 * The result of a product check (TAP-T11), in the web page's design.
 *
 * The screen opens the moment a tag is read and runs the check itself, so the
 * shopper watches "Checking your product…" here. What it shows for each
 * outcome is decided by `resultView` (pure and snapshot-tested); this
 * component lays that out and moves it.
 */
export function ResultScreen() {
  const nav = useNavigation<ResultNav>();
  const route = useRoute<ResultRoute>();
  const { check } = route.params;
  const reducedMotion = useReducedMotion();
  const { height: windowHeight } = useWindowDimensions();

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
  const startedAtRef = useRef(Date.now());
  // The check the outcome on screen answers. In the render where a new check
  // arrives, `outcome` still holds the last check's answer for a moment.
  const outcomeFor = useRef<unknown>(null);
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
    startedAtRef.current = startedAt;
    const base: CheckDeps = {
      fetch: (input, init) => fetch(input, init),
      verifierUrl: VERIFIER_URL,
      apiUrl: API_URL,
      appHeaders: askAuthHeaders(ASK_KEY, API_KEY),
      onRetry: () => {
        if (alive()) setRetrying(true);
      },
    };

    void (async () => {
      const device = check.kind === "tag" ? await phoneValue() : null;
      const deps: CheckDeps = { ...base, device };
      const first =
        check.kind === "tag" ? await checkTag(check.sun, deps) : await lookUpRecord(check.record, deps);
      // Remembered even if the screen has gone: the agents can still use it.
      const tapped = check.kind === "tag" ? freshTapOf(first, check.sun, device, Date.now()) : null;
      if (tapped) {
        useFreshTap.getState().remember(tapped);
        void fetchBrandPages(tapped, afterSaleDeps).then((pages) =>
          useFreshTap.getState().learn(tapped, { pages }),
        );
      }
      if (!alive()) return;
      // A passed item may still turn out to be private: its product is held
      // back, on screen and in the history, until its record has answered.
      const record = listingNeededFor(first);
      setDetailsPending(record !== null);
      outcomeFor.current = check;
      setOutcome(first);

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
      // The name from the FINAL outcome: a private item keeps none.
      if (tapped) useFreshTap.getState().learn(tapped, { name: refined.product?.name ?? null });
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

  // ── Stages and the one clock ──────────────────────────────────────────────
  const [stage, setStage] = useState<Stage>("checking");
  const [slow, setSlow] = useState(false);
  const [ticked, setTicked] = useState(0);
  const [pace, setPace] = useState<(typeof PACE)[keyof typeof PACE]>(PACE.full);
  const clock = useRef(new Animated.Value(0)).current;
  // The first answer starts the wrap-up; a refined answer (the listing) only
  // changes what is shown, never replays it.
  const landedFor = useRef<unknown>(null);
  // The wrap-up's timers belong to the check, not to a render: only a new
  // check or leaving the screen stops them.
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  // A new check: back to the checking frame.
  useEffect(() => {
    setStage("checking");
    setTicked(0);
    setSlow(false);
    clock.stopAnimation();
    clock.setValue(0);
    landedFor.current = null;
    const slowTimer = setTimeout(() => setSlow(true), STILL_CHECKING_AFTER_MS);
    return () => {
      clearTimeout(slowTimer);
      timers.current.forEach(clearTimeout);
      timers.current = [];
    };
  }, [check, clock]);

  useEffect(() => {
    // Only this check's own answer lands it: never the last check's answer,
    // which is still in `outcome` in the render where a new check arrives.
    if (!outcome || outcomeFor.current !== check || landedFor.current === check) return;
    landedFor.current = check;
    const done = stepsDoneFor(outcome);
    const feel = isAuthentic(outcome)
      ? Haptics.NotificationFeedbackType.Success
      : Haptics.NotificationFeedbackType.Warning;

    if (reducedRef.current) {
      setTicked(done);
      setStage("done");
      clock.setValue(10_000);
      haptic.notify(feel);
      return;
    }

    const took = Date.now() - startedAtRef.current;
    const p = took >= MIN_ON_SCREEN_MS ? PACE.brisk : PACE.full;
    const wait = Math.max(0, MIN_ON_SCREEN_MS - took);
    setPace(p);
    const at = (ms: number, fn: () => void) => timers.current.push(setTimeout(fn, wait + ms));

    at(0, () => {
      setTicked(Math.min(done, 2));
      setStage("landing");
      Animated.timing(clock, {
        toValue: p.leave + SETTLE_MS + 700,
        duration: p.leave + SETTLE_MS + 700,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start();
    });
    at(p.nextTick, () => setTicked(done));
    at(p.reveal, () => haptic.notify(feel));
    at(p.leave + 260, () => setStage("done"));
  }, [outcome, check, clock]);

  // ── Checking: the frame alone ─────────────────────────────────────────────
  const stepStates = (): [StepState, StepState, StepState] => {
    if (stage === "checking") {
      return check.kind === "tag" ? ["done", "active", "waiting"] : ["active", "waiting", "waiting"];
    }
    // The check is over: a step that did not finish is not "in progress" any more.
    return [0, 1, 2].map((i) => (i < ticked ? "done" : "waiting")) as [StepState, StepState, StepState];
  };

  const showFrame = stage !== "done";

  // ── The answer ───────────────────────────────────────────────────────────
  // One tree for both: the checking frame is the same element before and
  // after the answer lands, so its ring never restarts.
  const { reveal, leave } = pace;
  const t = (input: number[], output: number[], easing?: (v: number) => number) =>
    clock.interpolate({ inputRange: input, outputRange: output, easing, extrapolate: "clamp" });
  const landing = stage !== "done" || !reducedMotion;
  const headOpacity = t([reveal, reveal + 80], [1, 0]);
  const frameStyle = { opacity: t([leave, leave + 240], [1, 0]) };
  const sealMove = landing
    ? {
        transform: [
          { translateY: t([leave, leave + SETTLE_MS], [SEAL_DY, 0], SETTLE) },
          { scale: t([leave, leave + SETTLE_MS], [SEAL_BIG / SEAL, 1], SETTLE) },
        ],
      }
    : null;
  const titleMove = landing
    ? {
        opacity: t([reveal + 100, reveal + 360], [0, 1]),
        transform: [
          { translateY: t([reveal + 100, reveal + 360, leave, leave + SETTLE_MS], [TITLE_DY + 10, TITLE_DY, TITLE_DY, 0], SETTLE) },
        ],
      }
    : null;
  const lineMove = landing
    ? {
        opacity: t([leave + 260, leave + 560], [0, 1]),
        transform: [{ translateY: t([leave + 260, leave + 560], [8, 0]) }],
      }
    : null;
  const rise = (i: number) => {
    if (!landing) return null;
    const from = leave + 160 + i * 70;
    return {
      opacity: t([from, from + 400], [0, 1]),
      transform: [{ translateY: t([from, from + 550], [16, 0], SETTLE) }],
    };
  };

  const tone = view ? tones[view.tone] : tones.neutral;
  const openCheckout = () => {
    const url = view?.buy ? checkoutUrl(VERIFIER_URL, view.buy.record) : null;
    setBuyProblem(false);
    if (!url) {
      setBuyProblem(true);
      return;
    }
    Linking.openURL(url).catch(() => setBuyProblem(true));
  };
  const askAbout = (record: string) =>
    nav
      .getParent<NavigationProp<RootTabParamList>>()
      ?.navigate("Ask", { screen: "Chat", params: { assetTokenId: record }, initial: false });
  // The brand's own pages, for the tap this screen shows and no other.
  const freshTap = useFreshTap((s) => s.tap);
  const brandTap =
    check.kind === "tag" && outcome !== null && isSameTap(freshTap, check.sun) && freshTap?.record === outcome.record
      ? freshTap
      : null;
  const photo = view?.product?.image ? (mediaVariantUrl(view.product.image, "lg") ?? view.product.image) : undefined;
  // The photo's box takes the photo's own shape, so it is never cropped.
  const [photoRatio, onPhotoSize] = usePhotoRatio(photo);
  const basics = [view?.product?.brand, view?.product?.origin].filter(Boolean).join(" · ");

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView
        contentContainerStyle={[styles.content, showFrame && { minHeight: windowHeight }]}
        showsVerticalScrollIndicator={false}
        scrollEnabled={stage === "done"}
      >
        {view ? (
        <>
        <Wash tone={view.tone} height={340} />

        {/* The verdict: drawn above the checking frame while it lands. */}
        <View
          style={styles.hero}
          accessible
          accessibilityRole="summary"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${view.headline}. ${view.line}.`}
        >
          <Animated.View style={sealMove}>
            {/* Mounted when the wrap-up starts, so its entrance runs on the same clock. */}
            {stage === "checking" ? (
              <View style={styles.sealSpace} />
            ) : (
              <Seal tone={view.tone} glyph={view.glyph} play={!reducedMotion} delay={reveal} />
            )}
          </Animated.View>
          <Animated.Text style={[styles.headline, { color: tone.text }, titleMove]}>{view.headline}</Animated.Text>
          <Animated.Text style={[styles.line, lineMove]}>{view.line}.</Animated.Text>
          {view.note ? (
            <Animated.View style={[styles.noteRow, lineMove]}>
              <Ionicons name="time-outline" size={15} color={colors.textMuted} />
              <Text style={styles.note}>{view.note}</Text>
            </Animated.View>
          ) : null}
          {view.notice ? (
            <Animated.View style={[styles.notice, lineMove]}>
              <Text style={styles.noticeText}>{view.notice}</Text>
            </Animated.View>
          ) : null}
        </View>

        {/* The product */}
        {view.product ? (
          <Animated.View style={[styles.product, rise(0)]}>
            {photo ? (
              <View style={[styles.photoShadow, { shadowColor: toneRgba(view.tone, 1) }]}>
                <View style={[styles.photo, { aspectRatio: photoRatio }]}>
                  <AssetImage
                    uri={photo}
                    recyclingKey={outcome?.record ?? "product"}
                    style={styles.photoImage}
                    fallbackIconSize={48}
                    onSize={onPhotoSize}
                  />
                  {view.chips.length > 0 ? (
                    <View style={styles.chipsOver}>
                      <Chips labels={view.chips} />
                    </View>
                  ) : null}
                </View>
              </View>
            ) : view.chips.length > 0 ? (
              <Chips labels={view.chips} />
            ) : null}
            <Text style={styles.productName}>{view.product.name}</Text>
            {basics ? <Text style={styles.basics}>{basics}</Text> : null}
          </Animated.View>
        ) : null}
        {view.productNote ? (
          <Animated.View style={[styles.noteCard, rise(0)]}>
            <Ionicons name="information-circle-outline" size={17} color={colors.textMuted} />
            <Text style={styles.noteCardText}>{view.productNote}</Text>
          </Animated.View>
        ) : null}

        {/* Buy now (opens the web checkout) and Ask about this item */}
        {view.buy || view.ask ? (
          <Animated.View style={[styles.actions, rise(1)]}>
            {view.buy ? (
              <>
                <Button
                  label={view.buy.label}
                  onPress={openCheckout}
                  accessibilityRole="link"
                  accessibilityHint={view.buy.hint}
                />
                <Text style={styles.hint}>{buyProblem ? APP_COPY.buyCouldNotOpen : view.buy.hint}</Text>
              </>
            ) : null}
            {view.ask ? (
              <Button
                label={view.ask.label}
                kind="tint"
                icon="sparkles"
                onPress={() => askAbout(view.ask!.record)}
              />
            ) : null}
          </Animated.View>
        ) : null}

        {/* After the sale: the brand's own pages, only those it offers */}
        {brandTap && brandTap.pages.length > 0 ? (
          <Animated.View style={[styles.actions, rise(1)]}>
            <Text style={styles.brandTitle} accessibilityRole="header">
              {BRAND_PAGE_COPY.title}
            </Text>
            <BrandPages tap={brandTap} pages={brandTap.pages} />
          </Animated.View>
        ) : null}

        {/* What it means, what to do */}
        {view.sections.map((section, i) => (
          <Animated.View key={`${section.title ?? "s"}-${i}`} style={rise(2)}>
            <Section section={section} />
          </Animated.View>
        ))}

        {/* Technical details: closed until asked for */}
        <Animated.View style={rise(3)}>
          <Card>
            <Pressable
              style={({ pressed }) => [styles.drawerHead, pressed && styles.pressed]}
              onPress={() => setDetailsOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: detailsOpen }}
            >
              <Ionicons name="code-slash-outline" size={18} color={colors.textMuted} />
              <Text style={styles.drawerTitle}>{view.technical.title}</Text>
              <Ionicons name={detailsOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
            </Pressable>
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
          </Card>
        </Animated.View>

        <Animated.View style={rise(3)}>
          <Button
            label={view.action}
            kind={view.buy || view.ask ? "secondary" : "primary"}
            onPress={() => nav.goBack()}
          />
          <Text style={styles.footer}>{view.footer}</Text>
        </Animated.View>
        </>
        ) : null}

        {/* The checking frame, replayed over the answer while it lands. */}
        {showFrame ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.frameOver, { height: windowHeight }, frameStyle]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <CheckingFrame
              steps={stepStates()}
              slow={slow || retrying}
              reducedMotion={reducedMotion}
              headOpacity={view ? headOpacity : undefined}
              style={styles.frameInner}
            />
          </Animated.View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Chips({ labels }: { labels: string[] }) {
  return (
    <View style={styles.chips}>
      {labels.map((label) => (
        <View key={label} style={styles.chip}>
          <Text style={styles.chipText}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

function Section({ section }: { section: ViewSection }) {
  return (
    <Card innerStyle={styles.section}>
      {section.title ? (
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {section.title}
        </Text>
      ) : null}
      {section.items.map((item, i) => (
        <View key={`${item.body}-${i}`} style={styles.sectionItem}>
          {section.style === "steps" ? (
            <View style={styles.stepNumber}>
              <Text style={styles.stepNumberText}>{i + 1}</Text>
            </View>
          ) : null}
          <View style={styles.sectionItemText}>
            {item.title ? <Text style={styles.itemTitle}>{item.title}</Text> : null}
            <Text style={styles.itemBody}>{item.body}</Text>
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  brandTitle: { fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  container: { flex: 1, backgroundColor: colors.bg },
  // No top padding on the container: the frame over it is measured from its
  // very top edge, and the hero carries the space itself.
  content: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  hero: { alignItems: "center", paddingTop: CONTENT_TOP + HERO_TOP, paddingHorizontal: 8, paddingBottom: 4, zIndex: 3, elevation: 3 },
  sealSpace: { width: SEAL, height: SEAL },
  headline: {
    marginTop: 14,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "800",
    letterSpacing: -0.6,
    textAlign: "center",
  },
  line: { marginTop: 4, fontSize: 16, lineHeight: 24, color: colors.textSecondary, textAlign: "center", maxWidth: 340 },
  noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, marginTop: 10, maxWidth: 340 },
  note: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  notice: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noticeText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary, textAlign: "center" },
  product: { alignItems: "center", gap: 6, marginTop: 4 },
  photoShadow: {
    alignSelf: "stretch",
    borderRadius: 24,
    backgroundColor: colors.bg,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 22 },
    elevation: 6,
    marginBottom: 10,
  },
  photo: { borderRadius: 24, overflow: "hidden", aspectRatio: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" },
  photoImage: { width: "100%", height: "100%" },
  chipsOver: { position: "absolute", top: 12, left: 12, right: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "center" },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.94)",
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  productName: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
    color: colors.text,
    textAlign: "center",
  },
  basics: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
  noteCard: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  noteCardText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.textSecondary },
  actions: { gap: 10 },
  hint: { color: colors.textMuted, fontSize: 13, textAlign: "center", marginTop: -2 },
  section: { padding: 16, gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  sectionItem: { flexDirection: "row", gap: 10 },
  sectionItemText: { flex: 1, gap: 2 },
  stepNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepNumberText: { fontSize: 13, fontWeight: "700", color: colors.text },
  itemTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  itemBody: { color: colors.textSecondary, fontSize: 15, lineHeight: 22 },
  drawerHead: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingHorizontal: 16 },
  pressed: { backgroundColor: colors.surface },
  drawerTitle: { flex: 1, color: colors.textSecondary, fontSize: 15, fontWeight: "600" },
  drawerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  drawerLabel: { color: colors.textMuted, fontSize: 13, flexShrink: 1 },
  drawerValue: { color: colors.text, fontSize: 13, flexShrink: 1, textAlign: "right", fontWeight: "600" },
  footer: { color: colors.textMuted, fontSize: 13, lineHeight: 18, textAlign: "center", marginTop: 14 },
  frameOver: { position: "absolute", top: 0, left: 0, right: 0, zIndex: 2, elevation: 2, backgroundColor: colors.bg },
  frameInner: { flex: 1 },
});
