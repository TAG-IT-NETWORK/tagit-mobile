import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ASK_COPY } from "../chat/copy";
import { colors } from "../theme/colors";
import type { ChatMessage } from "../chat/store";

/**
 * One message. Questions sit on the right in the brand's blue; answers on the
 * left in a white card, with the assistant's mark on the first of a run.
 * While an answer is on its way and has no words yet, three dots pulse.
 */
export function ChatBubble({
  message,
  streaming,
  firstOfTurn = true,
}: {
  message: ChatMessage;
  streaming?: boolean;
  firstOfTurn?: boolean;
}) {
  const isUser = message.role === "user";
  const waiting = !isUser && streaming && message.content.length === 0;
  const empty = !isUser && !streaming && message.content.length === 0;
  const failed = !isUser && message.failed === true;

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant, firstOfTurn && styles.rowGap]}>
      {!isUser ? (
        <View style={[styles.avatar, !firstOfTurn && styles.avatarHidden]}>
          {firstOfTurn ? <Ionicons name="sparkles" size={14} color={colors.textInverse} /> : null}
        </View>
      ) : null}
      <View style={[styles.bubble, isUser ? styles.user : styles.assistant, failed && styles.failed]}>
        {waiting ? (
          <TypingDots />
        ) : failed ? (
          <View style={styles.failedRow}>
            <Ionicons name="alert-circle" size={18} color={colors.warning} />
            <Text style={[styles.text, styles.textFailed]} selectable>
              {message.content}
            </Text>
          </View>
        ) : (
          <Text
            style={[styles.text, isUser ? styles.textUser : styles.textAssistant, empty && styles.textEmpty]}
            selectable
          >
            {empty ? ASK_COPY.noAnswer : message.content}
            {streaming && !isUser ? " ▍" : ""}
          </Text>
        )}
      </View>
    </View>
  );
}

function TypingDots() {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  const dot = (offset: number) => ({
    opacity: t.interpolate({
      inputRange: [0, offset, offset + 0.2, offset + 0.4, 1],
      outputRange: [0.3, 0.3, 1, 0.3, 0.3],
      extrapolate: "clamp",
    }),
  });
  return (
    <View style={styles.dots} accessibilityLabel="Writing an answer">
      <Animated.View style={[styles.dot, dot(0)]} />
      <Animated.View style={[styles.dot, dot(0.2)]} />
      <Animated.View style={[styles.dot, dot(0.4)]} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { width: "100%", marginTop: 4, flexDirection: "row", alignItems: "flex-end", gap: 8 },
  rowGap: { marginTop: 12 },
  rowUser: { justifyContent: "flex-end" },
  rowAssistant: { justifyContent: "flex-start" },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  avatarHidden: { backgroundColor: "transparent" },
  bubble: { maxWidth: "82%", paddingHorizontal: 15, paddingVertical: 10, borderRadius: 20 },
  user: { backgroundColor: colors.brand, borderBottomRightRadius: 6 },
  assistant: {
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
    shadowColor: "#0B0F17",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  text: { fontSize: 16.5, lineHeight: 24 },
  textUser: { color: colors.textInverse },
  textAssistant: { color: colors.text },
  textEmpty: { color: colors.textMuted, fontStyle: "italic" },
  failed: { backgroundColor: colors.warningDim, borderColor: colors.warningLine },
  failedRow: { flexDirection: "row", gap: 8, alignItems: "flex-start", flexShrink: 1 },
  textFailed: { color: colors.warning, flexShrink: 1, fontSize: 15.5, lineHeight: 22 },
  dots: { flexDirection: "row", gap: 5, paddingVertical: 8, paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textMuted },
});
