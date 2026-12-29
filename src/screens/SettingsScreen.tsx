import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Pressable, Alert, Linking, Switch, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { haptic } from "../settings/haptic";
import { useSettings } from "../settings/store";
import { PROFILE_LINKS } from "../settings/profileLinks";
import { useChatStore } from "../chat/store";
import { ACCOUNT_COPY } from "../account/copy";
import { useEmailAccount } from "../account/session";
import { useAccountStore } from "../account/store";
import { useMyItems } from "../account/useMyItems";
import { resetSignIn } from "../account/useSignIn";
import { inUse } from "../vault/filter";
import type { Address } from "viem";
import { useWallet } from "../wallet/useWallet";
import { useBalance } from "../wallet/useBalance";
import { useHistory } from "../hooks/useHistory";
import { API_URL, VERIFIER_URL, DEV_OWNER } from "../config/env";

const ACCOUNT = ACCOUNT_COPY.profile;
import { BASE_SEPOLIA_CHAIN_ID } from "../onchain/addresses";
import { colors } from "../theme/colors";
import { spacing, radius, fontSize } from "../theme/spacing";
import type { ProfileStackParamList, RootTabParamList } from "../navigation/types";

function shorten(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

function host(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

const appVersion = Constants.expoConfig?.version ?? "0.1.0";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Row({
  label,
  value,
  icon,
  onPress,
  destructive,
  first,
  plain,
}: {
  label: string;
  value?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  destructive?: boolean;
  first?: boolean;
  /** Tappable without looking like a link (no chevron). */
  plain?: boolean;
}) {
  const color = destructive ? colors.error : colors.text;
  const body = (
    <View style={[styles.row, !first && styles.rowBorder]}>
      {icon && (
        <Ionicons name={icon} size={20} color={destructive ? colors.error : colors.textSecondary} />
      )}
      <Text style={[styles.rowLabel, { color }]}>{label}</Text>
      <View style={styles.rowRight}>
        {value !== undefined && (
          <Text style={styles.rowValue} numberOfLines={1} ellipsizeMode="middle">
            {value}
          </Text>
        )}
        {onPress && !destructive && !plain && (
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        )}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={plain ? 1 : 0.7} accessibilityRole={plain ? undefined : "button"}>
      {body}
    </TouchableOpacity>
  );
}

/** Taps on the version row that open the developer section. */
const DEVELOPER_TAPS = 7;

/**
 * Profile: what you have, the settings that live on this phone, help, and
 * About. The wallet, network and server details are for testers: they sit
 * in a Developer info section that opens after seven taps on the version.
 */
export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const { activeAddress, mode, forget } = useWallet();
  const { assets } = useMyItems();
  // Retired items left the everyday list, so they are not counted here.
  const itemCount = inUse(assets).length;
  const emailAccount = useEmailAccount();
  const emailAddress = useAccountStore((s) => s.address);
  const { records, clear: clearHistory, refresh: refreshHistory } = useHistory();
  const haptics = useSettings((s) => s.haptics);
  const setHaptics = useSettings((s) => s.setHaptics);
  const clearChats = useChatStore((s) => s.clearAll);
  const [versionTaps, setVersionTaps] = useState(0);
  const developer = versionTaps >= DEVELOPER_TAPS;

  useFocusEffect(
    useCallback(() => {
      refreshHistory();
    }, [refreshHistory]),
  );

  const confirmClearHistory = () =>
    Alert.alert("Clear check history?", "This deletes the list of products you checked on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => void clearHistory() },
    ]);

  const confirmClearChats = () =>
    Alert.alert("Clear Ask conversations?", "This deletes every Ask conversation on this phone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: clearChats },
    ]);

  // Ends the email sign-in on this phone. The key made on this phone is not
  // part of it and stays where it is.
  const confirmSignOut = () =>
    Alert.alert(ACCOUNT.signOutTitle, ACCOUNT.signOutBody, [
      { text: ACCOUNT.cancel, style: "cancel" },
      {
        text: ACCOUNT.signOutConfirm,
        style: "destructive",
        onPress: () => void emailAccount.signOut().then(resetSignIn, resetSignIn),
      },
    ]);

  const open = (url: string) => void Linking.openURL(url).catch(() => {});

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.stats}>
          <Pressable
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
            onPress={() => tabs.navigate("Vault", { screen: "VaultList" })}
            accessibilityRole="button"
            accessibilityLabel={`${itemCount} items. Open My items.`}
          >
            <Text style={styles.statNumber}>{itemCount}</Text>
            <Text style={styles.statLabel}>{itemCount === 1 ? "Item" : "Items"}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [styles.stat, pressed && styles.pressed]}
            onPress={() => tabs.navigate("Tap", { screen: "History" })}
            accessibilityRole="button"
            accessibilityLabel={`${records.length} checks. Open check history.`}
          >
            <Text style={styles.statNumber}>{records.length}</Text>
            <Text style={styles.statLabel}>{records.length === 1 ? "Check" : "Checks"}</Text>
          </Pressable>
        </View>

        {emailAccount.available ? (
          <Section title={ACCOUNT.section}>
            {emailAccount.signedIn ? (
              <>
                <Row first icon="mail-outline" label={ACCOUNT.emailRow} value={emailAccount.email ?? ""} />
                {emailAccount.settingUp ? <Row icon="hourglass-outline" label={ACCOUNT.settingUp} /> : null}
                {emailAccount.setupFailed ? (
                  <Row icon="alert-circle-outline" label={ACCOUNT.setupFailed} onPress={emailAccount.retrySetup} />
                ) : null}
                <Row icon="log-out-outline" label={ACCOUNT.signOut} destructive onPress={confirmSignOut} />
              </>
            ) : emailAddress ? (
              // An address is kept but there is no session to show: the
              // provider is still loading, or cannot be reached. The person
              // can always sign out, so the account's items can always be
              // taken off this phone.
              <>
                <Row
                  first
                  icon="mail-outline"
                  label={ACCOUNT.keptRow}
                  value={emailAccount.unreachable ? ACCOUNT.unreachable : ACCOUNT.checking}
                />
                {emailAccount.unreachable ? (
                  <View style={[styles.row, styles.rowBorder]}>
                    <Text style={styles.accountNote}>{ACCOUNT.unreachableNote}</Text>
                  </View>
                ) : null}
                <Row icon="log-out-outline" label={ACCOUNT.signOut} destructive onPress={confirmSignOut} />
              </>
            ) : (
              <>
                <Row first icon="mail-outline" label={ACCOUNT.signIn} onPress={() => navigation.navigate("SignIn")} />
                <View style={[styles.row, styles.rowBorder]}>
                  <Text style={styles.accountNote}>{ACCOUNT.signedOutNote}</Text>
                </View>
              </>
            )}
          </Section>
        ) : null}

        <Section title="Settings">
          <View style={styles.row}>
            <Ionicons name="phone-portrait-outline" size={20} color={colors.textSecondary} />
            <Text style={styles.rowLabel}>Vibration</Text>
            <View style={styles.rowRight}>
              <Switch
                value={haptics}
                onValueChange={setHaptics}
                trackColor={{ false: colors.border, true: colors.brand }}
                thumbColor={colors.bg}
                accessibilityLabel="Vibration"
              />
            </View>
          </View>
          <Row icon="document-lock-outline" label="What this phone stores" onPress={() => navigation.navigate("PhoneData")} />
        </Section>

        <Section title="Your data">
          <Row first icon="time-outline" label="Clear check history" destructive onPress={confirmClearHistory} />
          <Row icon="chatbubbles-outline" label="Clear Ask conversations" destructive onPress={confirmClearChats} />
        </Section>

        <Section title="Help">
          <Row first icon="mail-outline" label="Contact us" onPress={() => open(PROFILE_LINKS.contact)} />
          <Row icon="shield-outline" label="Privacy policy" onPress={() => open(PROFILE_LINKS.privacy)} />
          <Row icon="document-text-outline" label="Terms" onPress={() => open(PROFILE_LINKS.terms)} />
        </Section>

        <Section title="About">
          <Row
            first
            icon="information-circle-outline"
            label="Version"
            value={appVersion}
            onPress={developer ? undefined : () => setVersionTaps((n) => n + 1)}
            plain
          />
        </Section>

        {developer ? (
          <DeveloperInfo
            activeAddress={activeAddress}
            emailAddress={emailAddress}
            mode={mode}
            forget={forget}
            onReceive={() => navigation.navigate("Receive")}
            onAgents={() => tabs.navigate("Agents", { screen: "AgentsList", initial: false })}
          />
        ) : null}

        <Text style={styles.tagline}>TAG IT</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

/** For testers: the wallet, the network and the servers this build talks to. */
function DeveloperInfo({
  activeAddress,
  emailAddress,
  mode,
  forget,
  onReceive,
  onAgents,
}: {
  activeAddress: string | null;
  /** The email account's address, when signed in. Shown in full, for testers. */
  emailAddress: string | null;
  mode: string | null;
  forget: () => Promise<void> | void;
  onReceive: () => void;
  onAgents: () => void;
}) {
  const { eth } = useBalance((activeAddress as Address | null) ?? null);
  const [copied, setCopied] = useState(false);

  const copyAddress = async () => {
    if (!activeAddress) return;
    await Clipboard.setStringAsync(activeAddress);
    haptic.notify(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const confirmForget = () =>
    Alert.alert(
      "Forget wallet?",
      "This removes the on-device wallet key. If you haven't backed it up, any assets it holds become unrecoverable.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Forget", style: "destructive", onPress: () => void forget() },
      ],
    );

  return (
    <>
      <Section title="Developer info · wallet">
        <Row
          first
          icon="wallet-outline"
          label="Address"
          value={activeAddress ? shorten(activeAddress) : "No wallet"}
        />
        {activeAddress && (
          <Row icon="information-circle-outline" label="Type" value={mode === "connected" ? "Connected" : "On-device"} />
        )}
        {activeAddress && <Row icon="cash-outline" label="Balance" value={eth ? `${eth} ETH` : "…"} />}
        {/* Hidden under DEV_OWNER: the Vault then shows someone else's
            assets, and soliciting deposits to the device wallet would
            strand the user (same rule as the Transfer button). */}
        {activeAddress && !DEV_OWNER && <Row icon="qr-code-outline" label="Receive" onPress={onReceive} />}
        {activeAddress && (
          <View style={[styles.row, styles.rowBorder, styles.addressBlock]}>
            <Text style={styles.addressHint}>Full address</Text>
            <Text style={styles.fullAddress} selectable>
              {activeAddress}
            </Text>
            <TouchableOpacity onPress={copyAddress} style={styles.copyBtn} activeOpacity={0.7}>
              <Ionicons
                name={copied ? "checkmark" : "copy-outline"}
                size={16}
                color={copied ? colors.success : colors.accent}
              />
              <Text style={[styles.copyText, copied && { color: colors.success }]}>
                {copied ? "Copied" : "Copy address"}
              </Text>
            </TouchableOpacity>
          </View>
        )}
        {activeAddress && <Row icon="trash-outline" label="Forget wallet" destructive onPress={confirmForget} />}
      </Section>

      {emailAddress ? (
        <Section title="Developer info · email account">
          <View style={[styles.row, styles.addressBlock]}>
            <Text style={styles.addressHint}>Full address</Text>
            <Text style={styles.fullAddress} selectable>
              {emailAddress}
            </Text>
          </View>
        </Section>
      ) : null}

      <Section title="Developer info · network">
        <Row first icon="link-outline" label="Chain" value={`Base Sepolia (${BASE_SEPOLIA_CHAIN_ID})`} />
        <Row icon="shield-checkmark-outline" label="Verifier" value={host(VERIFIER_URL)} />
        <Row icon="server-outline" label="Backend" value={host(API_URL)} />
        <Row icon="globe-outline" label="Agent standard" value="ERC-8004" />
        <Row icon="hardware-chip-outline" label="Network agents" onPress={onAgents} />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg },
  section: { gap: spacing.sm },
  sectionTitle: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginLeft: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  addressBlock: { flexDirection: "column", alignItems: "flex-start", gap: spacing.xs },
  addressHint: { fontSize: fontSize.xs, color: colors.textMuted },
  fullAddress: { fontSize: fontSize.sm, color: colors.text, fontFamily: "monospace" },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: spacing.xs, marginTop: spacing.xs, paddingVertical: 4 },
  copyText: { fontSize: fontSize.sm, color: colors.accent, fontWeight: "700" },
  // Label keeps its natural width (never collapses to a char-per-line column);
  // the value fills the rest and truncates in the middle for long URLs.
  rowLabel: { fontSize: fontSize.md, color: colors.text },
  accountNote: { flex: 1, fontSize: fontSize.sm, color: colors.textMuted, lineHeight: 19 },
  rowRight: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: spacing.xs },
  rowValue: { flexShrink: 1, textAlign: "right", fontSize: fontSize.sm, color: colors.textSecondary, fontFamily: "monospace" },
  stats: { flexDirection: "row", gap: spacing.md },
  stat: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: { opacity: 0.7 },
  statNumber: { fontSize: 30, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  statLabel: { fontSize: fontSize.sm, color: colors.textMuted, fontWeight: "600", marginTop: 2 },
  tagline: {
    textAlign: "center",
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginTop: spacing.sm,
  },
});
