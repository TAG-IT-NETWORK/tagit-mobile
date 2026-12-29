/**
 * Ask the brand to clear a report (SEC-RESET-002 section 11, flow B): pick
 * one of three reasons, tap the item's own tag, confirm on the phone. The
 * request changes nothing by itself; the brand answers.
 *
 * The rules are in src/owner-actions/clear-request.ts, with tests. This
 * screen reads the tag, shows where things stand and joins the two steps:
 * the confirm button works only with a tap of this item's tag in hand.
 */
import React, { useCallback, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Address } from "viem";
import { useFocusEffect } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useWallet } from "../wallet/useWallet";
import { useAccountStore } from "../account/store";
import { addressOf, type AccountKind } from "../account/accounts";
import { ACCOUNT_COPY } from "../account/copy";
import { phoneValue } from "../after-sale/device";
import { startTap } from "../after-sale/fresh-tap";
import { Button } from "../components/design/Button";
import { API_KEY, API_URL, ASK_KEY, VERIFIER_URL } from "../config/env";
import { useVerify } from "../hooks/useVerify";
import { clearTapOf, type ClearTap } from "../owner-actions/clear-request";
import { CLEAR_COPY, actionPrompt } from "../owner-actions/copy";
import { useClearRequest, useStillOnScreen } from "../owner-actions/hooks";
import { REQUEST_CLEAR, type ClearReason } from "../owner-actions/message";
import { askAuthHeaders } from "../services/ask-request";
import { checkTag } from "../tap/check";
import { colors } from "../theme/colors";
import { spacing, radius, fontSize } from "../theme/spacing";
import type { VaultStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<VaultStackParamList, "AskToClear">;

export function ClearRequestScreen({ route, navigation }: Props) {
  const { tokenId, assetName } = route.params;
  const account: AccountKind = route.params.account === "email" ? "email" : "phone";
  const { activeAddress } = useWallet();
  const emailAddress = useAccountStore((s) => s.address);
  const owner = addressOf(account, activeAddress, emailAddress) as Address | null;

  const reader = useVerify();
  const { busy, ask } = useClearRequest();
  const onScreen = useStillOnScreen();
  const [reason, setReason] = useState<ClearReason>(CLEAR_COPY.reasons[0].value);
  const [tap, setTap] = useState<ClearTap | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const reading = reader.phase === "scanning";
  // Someone who leaves while the phone is waiting for a tag stops the reading,
  // also when they only change tabs: another screen may want the next tap.
  const stopReading = useRef<(() => void) | null>(null);
  stopReading.current = reading ? reader.cancel : null;
  useFocusEffect(useCallback(() => () => stopReading.current?.(), []));

  if (!owner) {
    return (
      <View style={styles.center}>
        <Text style={styles.problem}>{account === "email" ? ACCOUNT_COPY.manage.signInFirst : "Set up My items first."}</Text>
      </View>
    );
  }

  const readTag = async () => {
    if (reading) {
      reader.cancel();
      return;
    }
    setProblem(null);
    setTap(null);
    const sun = await reader.startScan();
    if (sun === null || !onScreen.current) return;
    const at = Date.now();
    setChecking(true);
    // The tap an agent's page may still hold is not this phone's last one any more.
    startTap(sun, at, async () => []);
    // The check tells the server which phone tapped; the request is held to it.
    const device = await phoneValue();
    const outcome = await checkTag(sun, {
      fetch: (input, init) => fetch(input, init),
      verifierUrl: VERIFIER_URL,
      apiUrl: API_URL,
      appHeaders: askAuthHeaders(ASK_KEY, API_KEY),
      device,
    });
    if (!onScreen.current) return;
    setChecking(false);
    const got = clearTapOf(outcome, sun, device, tokenId, at);
    if (got.ok) setTap(got.tap);
    else setProblem(got.error);
  };

  const confirm = async () => {
    if (tap === null) return;
    setProblem(null);
    const outcome = await ask({ tokenId, reason, owner, account, tap, prompt: actionPrompt(REQUEST_CLEAR, tokenId) });
    if (outcome === null || !onScreen.current) return;
    if (outcome.ok) {
      setSent(true);
      return;
    }
    setProblem(outcome.error);
    if (outcome.tapAgain) setTap(null);
  };

  if (sent) {
    return (
      <View style={styles.center}>
        <Ionicons name="checkmark-circle" size={64} color={colors.success} />
        <Text style={styles.title}>{CLEAR_COPY.sentTitle}</Text>
        <Text style={styles.sub}>{CLEAR_COPY.sentLine}</Text>
        <Button label="Done" onPress={() => navigation.navigate("AssetDetail", { tokenId, refresh: Date.now() })} style={styles.wide} />
      </View>
    );
  }

  const working = checking || busy !== null;
  const noReader = reader.nfcStatus === "unsupported";
  const line = noReader
    ? CLEAR_COPY.noReader
    : reading
      ? CLEAR_COPY.tapReading
      : checking
        ? CLEAR_COPY.tapChecking
        : tap !== null
          ? CLEAR_COPY.tapDone
          : CLEAR_COPY.tapLine;

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View>
        <Text style={styles.title}>{CLEAR_COPY.title}</Text>
        <Text style={styles.sub}>
          Item {tokenId}
          {assetName ? ` · ${assetName}` : ""}
        </Text>
      </View>
      <Text style={styles.blurb}>{CLEAR_COPY.blurb}</Text>

      <Text style={styles.label}>{CLEAR_COPY.reasonLabel}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {CLEAR_COPY.reasons.map((r) => {
          const on = r.value === reason;
          return (
            <Pressable
              key={r.value}
              onPress={() => setReason(r.value)}
              disabled={working}
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled: working }}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.line} accessibilityLiveRegion="polite">
        {line}
      </Text>
      {problem ?? reader.error ? (
        <Text style={styles.problem} accessibilityLiveRegion="polite">
          {problem ?? reader.error}
        </Text>
      ) : null}

      {tap === null ? (
        <Button
          label={reading ? CLEAR_COPY.tapStop : CLEAR_COPY.tapButton}
          icon="phone-portrait-outline"
          kind={reading ? "secondary" : "primary"}
          onPress={() => void readTag()}
          disabled={working || noReader}
        />
      ) : (
        <>
          <Button label={CLEAR_COPY.confirmButton} icon="finger-print" onPress={() => void confirm()} disabled={working} />
          <Text style={styles.note}>You'll confirm with Face ID, your fingerprint or your passcode.</Text>
          {account === "email" ? <Text style={styles.note}>{ACCOUNT_COPY.manage.signedWith}</Text> : null}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg, padding: spacing.lg, gap: spacing.md },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: "800" },
  sub: { color: colors.textSecondary, fontSize: fontSize.md, textAlign: "left" },
  blurb: { color: colors.text, fontSize: fontSize.md, lineHeight: 22 },
  label: { color: colors.text, fontSize: fontSize.md, fontWeight: "700", marginTop: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 44,
    justifyContent: "center",
  },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.accentDim },
  chipText: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: "600" },
  chipTextOn: { color: colors.primary },
  line: { color: colors.textSecondary, fontSize: fontSize.md, lineHeight: 22, marginTop: spacing.sm },
  problem: { color: colors.error, fontSize: fontSize.md, lineHeight: 22 },
  note: { color: colors.textMuted, fontSize: fontSize.sm, textAlign: "center" },
  wide: { alignSelf: "stretch" },
});
