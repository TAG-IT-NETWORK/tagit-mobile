import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Linking,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { ACCOUNT_COPY } from "../account/copy";
import { useEmailAccount } from "../account/session";
import { useSignIn } from "../account/useSignIn";
import { PROFILE_LINKS } from "../settings/profileLinks";
import { colors } from "../theme/colors";
import { spacing, radius, fontSize } from "../theme/spacing";
import type { RootTabParamList } from "../navigation/types";

const COPY = ACCOUNT_COPY.signIn;

/**
 * Profile → Sign in with email (SEC-RESET-002 section 13, flow A).
 *
 * Two steps: the email, then the 6-digit code the sign-in provider emails.
 * Nothing here signs, sends or moves an item. The rules (what counts as an
 * email, one code request per 30 seconds, what a wrong code does) are in
 * src/account/flow.ts; this file is the layout around them. "You are signed
 * in" is shown from the session alone, never from the form.
 */
export function SignInScreen() {
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const account = useEmailAccount();
  const { state, askForCode, submit, back } = useSignIn();
  const [email, setEmail] = useState(state.email);
  const [code, setCode] = useState("");
  // The provider took the code a moment ago and the session is on its way.
  // Local to this visit: whether a person IS signed in comes from the session.
  const [justSignedIn, setJustSignedIn] = useState(false);

  // If the session does not follow, go back to the form instead of waiting for ever.
  useEffect(() => {
    if (!justSignedIn || account.signedIn) return;
    const timer = setTimeout(() => setJustSignedIn(false), 15_000);
    return () => clearTimeout(timer);
  }, [justSignedIn, account.signedIn]);

  const signIn = async () => {
    if (await submit(code)) {
      setCode("");
      setJustSignedIn(true);
    }
  };

  if (!account.available) {
    return (
      <View style={styles.center}>
        <Text style={styles.lead}>{COPY.unavailable}</Text>
      </View>
    );
  }

  if (account.signedIn) {
    return (
      <View style={styles.center}>
        <Ionicons name="checkmark-circle" size={56} color={colors.success} />
        <Text style={styles.title}>{COPY.done}</Text>
        {account.email ? <Text style={styles.lead}>{account.email}</Text> : null}
        {account.settingUp ? (
          <View style={styles.settingUp}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.note}>{COPY.settingUp}</Text>
          </View>
        ) : null}
        {account.setupFailed ? (
          <>
            <Text style={styles.error}>{COPY.setupFailed}</Text>
            <Pressable onPress={account.retrySetup} hitSlop={8} accessibilityRole="button">
              <Text style={styles.link}>{COPY.tryAgain}</Text>
            </Pressable>
          </>
        ) : null}
        <Pressable
          onPress={() => tabs.navigate("Vault", { screen: "VaultList" })}
          style={({ pressed }) => [styles.primaryBtn, styles.doneBtn, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>{COPY.openItems}</Text>
        </Pressable>
      </View>
    );
  }

  if (justSignedIn) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.lead}>{COPY.signingIn}</Text>
      </View>
    );
  }

  const busy = state.busy;
  const onCodeStep = state.phase === "code";

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.lead}>{onCodeStep ? COPY.codeLead(state.email) : COPY.lead}</Text>

        {onCodeStep ? (
          <>
            <Text style={styles.label}>{COPY.codeLabel}</Text>
            <TextInput
              style={styles.input}
              value={code}
              onChangeText={setCode}
              placeholder={COPY.codePlaceholder}
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              maxLength={6}
              editable={!busy}
              accessibilityLabel={COPY.codeLabel}
              onSubmitEditing={() => void signIn()}
            />
            <Pressable
              onPress={() => void signIn()}
              disabled={busy}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed, busy && styles.disabled]}
              accessibilityRole="button"
            >
              {busy ? <ActivityIndicator color={colors.textInverse} /> : <Text style={styles.primaryText}>{COPY.submit}</Text>}
            </Pressable>
            {state.error ? <Text style={styles.error}>{state.error}</Text> : null}
            <Pressable onPress={() => void askForCode(state.email)} disabled={busy} hitSlop={8} accessibilityRole="button">
              <Text style={styles.link}>{COPY.resend}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setCode("");
                back();
              }}
              disabled={busy}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.link}>{COPY.changeEmail}</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.label}>{COPY.emailLabel}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder={COPY.emailPlaceholder}
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              textContentType="emailAddress"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect={false}
              editable={!busy}
              accessibilityLabel={COPY.emailLabel}
              onSubmitEditing={() => void askForCode(email)}
            />
            <Pressable
              onPress={() => void askForCode(email)}
              disabled={busy || !account.ready}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && styles.pressed,
                (busy || !account.ready) && styles.disabled,
              ]}
              accessibilityRole="button"
            >
              {busy ? (
                <ActivityIndicator color={colors.textInverse} />
              ) : (
                <Text style={styles.primaryText}>{COPY.sendCode}</Text>
              )}
            </Pressable>
            {state.error ? <Text style={styles.error}>{state.error}</Text> : null}
          </>
        )}

        <Text style={styles.note}>
          {COPY.privacy}{" "}
          <Text style={styles.noteLink} onPress={() => void Linking.openURL(PROFILE_LINKS.privacy).catch(() => {})}>
            {COPY.privacyLink}
          </Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: "800", textAlign: "center" },
  lead: { color: colors.textSecondary, fontSize: fontSize.md, lineHeight: 22 },
  label: { color: colors.text, fontSize: fontSize.sm, fontWeight: "700" },
  input: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: fontSize.lg,
    color: colors.text,
    minHeight: 52,
  },
  primaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    minHeight: 52,
  },
  doneBtn: { alignSelf: "stretch", marginTop: spacing.lg },
  primaryText: { color: colors.textInverse, fontSize: fontSize.lg, fontWeight: "700" },
  link: { color: colors.accent, fontSize: fontSize.md, fontWeight: "600", paddingVertical: spacing.xs },
  error: { color: colors.error, fontSize: fontSize.sm },
  note: { color: colors.textMuted, fontSize: fontSize.sm, lineHeight: 19, marginTop: spacing.md },
  noteLink: { color: colors.accent, fontWeight: "600" },
  settingUp: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.85 },
});
