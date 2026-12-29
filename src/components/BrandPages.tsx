import React, { useRef, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { askForBrandPage, type BrandPage } from "../after-sale/api";
import { BRAND_PAGE_COPY, problemText } from "../after-sale/copy";
import { afterSaleDeps } from "../after-sale/deps";
import type { FreshTap } from "../after-sale/fresh-tap";
import { Button } from "./design/Button";
import { colors } from "../theme/colors";

const ICONS = {
  return: "arrow-undo-outline",
  warranty: "shield-outline",
  repair: "construct-outline",
  shop: "bag-handle-outline",
} as const;

/**
 * Buttons that open the brand's own site for an item this phone just tapped
 * (SEC-RESET-002 section 11, flow A). Nothing is asked for until a button is
 * pressed, and the address opens in the phone's own browser, never inside the
 * app.
 */
export function BrandPages({
  tap,
  pages,
  first = "secondary",
}: {
  tap: FreshTap;
  pages: readonly BrandPage[];
  /** How the first button looks: the page's main action, or one of several. */
  first?: "primary" | "secondary";
}) {
  const [busy, setBusy] = useState<BrandPage | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // A ref as well as the state: two quick presses arrive before a re-render.
  const pressed = useRef(false);
  if (pages.length === 0) return null;

  const open = async (page: BrandPage) => {
    if (pressed.current) return;
    pressed.current = true;
    setBusy(page);
    setProblem(null);
    try {
      const answer = await askForBrandPage(tap, page, afterSaleDeps);
      if (answer.kind !== "go") {
        setProblem(problemText(answer.kind));
        return;
      }
      await Linking.openURL(answer.url);
    } catch {
      setProblem(BRAND_PAGE_COPY.later);
    } finally {
      pressed.current = false;
      setBusy(null);
    }
  };

  return (
    <View style={styles.group}>
      {pages.map((page, i) => (
        <Button
          key={page}
          label={BRAND_PAGE_COPY.buttons[page]}
          icon={ICONS[page]}
          kind={i === 0 ? first : "secondary"}
          disabled={busy !== null}
          onPress={() => void open(page)}
          accessibilityRole="link"
          accessibilityHint={BRAND_PAGE_COPY.opensOne}
        />
      ))}
      <Text style={[styles.note, problem !== null && styles.problem]} accessibilityLiveRegion="polite">
        {problem ?? (pages.length === 1 ? BRAND_PAGE_COPY.opensOne : BRAND_PAGE_COPY.opens)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  note: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: "center" },
  problem: { color: colors.warning },
});
