import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AssetImage } from "../components/AssetImage";
import { ChatBubble } from "../components/ChatBubble";
import { ASK_COPY } from "../chat/copy";
import { useAsk } from "../chat/useAsk";
import { REGISTRY_STATE_WORDS } from "../tap/view";
import { detailImageUri } from "../vault/display";
import { useAssetDetail } from "../vault/useVault";
import { colors, tones, toneRgba } from "../theme/colors";
import { shadow } from "../theme/spacing";
import type { AskStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<AskStackParamList, "Chat">;

/** The server takes up to 8000 characters a turn; a question never needs that. */
const MAX_QUESTION = 2000;

/**
 * One conversation. About one item when `assetTokenId` is set: the item is
 * pinned at the top so it is always clear what the answers are about, and the
 * server grounds every answer on that item's record (it loads the record
 * itself, through the same visibility rules as the item page).
 */
export function ChatScreen({ route, navigation }: Props) {
  const record = route.params?.assetTokenId;
  const { messages, streaming, busyElsewhere, send, stop, clear } = useAsk(record);
  const [input, setInput] = useState("");
  const listRef = useRef<FlatList>(null);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: record ? ASK_COPY.tabTitle : ASK_COPY.generalTitle,
      headerRight: () =>
        messages.length > 0 ? (
          <Pressable onPress={clear} hitSlop={10} accessibilityRole="button" accessibilityLabel={ASK_COPY.newChat}>
            <Ionicons name="create-outline" size={23} color={colors.accent} />
          </Pressable>
        ) : null,
    });
  }, [navigation, record, messages.length, clear]);

  useEffect(() => {
    if (messages.length > 0) listRef.current?.scrollToEnd({ animated: true });
  }, [messages]);

  // An agent opened this conversation with its question: ask it once. Not
  // again if it is already the last question asked here; if another answer
  // is still on its way, leave it in the box instead.
  const starter = route.params?.starter;
  useEffect(() => {
    if (!starter) return;
    const lastQuestion = [...messages].reverse().find((m) => m.role === "user");
    if (lastQuestion?.content === starter) {
      // already asked: just show the conversation
    } else if (streaming || busyElsewhere) setInput(starter);
    else send(starter);
    navigation.setParams({ starter: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [starter]);

  const canSend = !!input.trim() && !streaming && !busyElsewhere;
  const onSend = (text: string) => {
    if (!text.trim() || streaming || busyElsewhere) return;
    send(text);
    setInput("");
  };

  const header = record ? (
    <ItemHeader record={record} onChange={() => navigation.popTo("AskHome")} />
  ) : (
    <View style={styles.generalHead}>
      <Text style={styles.generalNote}>{ASK_COPY.generalNote}</Text>
      <Pressable onPress={() => navigation.popTo("AskHome")} hitSlop={8} accessibilityRole="button">
        <Text style={styles.link}>{ASK_COPY.change}</Text>
      </Pressable>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 96 : 0}
    >
      {header}

      {messages.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.badge}>
            <Ionicons name="sparkles" size={22} color={colors.textInverse} />
          </View>
          <Text style={styles.emptyTitle}>{record ? ASK_COPY.chatTitle : ASK_COPY.generalTitle}</Text>
          <View style={styles.suggestions}>
            {(record ? ASK_COPY.suggestionsItem : ASK_COPY.suggestionsGeneral).map((s) => (
              <Pressable
                key={s}
                style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
                onPress={() => onSend(s)}
                accessibilityRole="button"
              >
                <Text style={styles.chipText}>{s}</Text>
                <Ionicons name="arrow-forward" size={15} color={colors.accent} />
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.list}
          keyboardDismissMode="interactive"
          renderItem={({ item, index }) => (
            <ChatBubble
              message={item}
              streaming={streaming && index === messages.length - 1}
              firstOfTurn={index === 0 || messages[index - 1]?.role !== item.role}
            />
          )}
        />
      )}

      {busyElsewhere ? <Text style={styles.busy}>{ASK_COPY.busyElsewhere}</Text> : null}
      <View style={styles.inputBar}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder={record ? ASK_COPY.placeholder : ASK_COPY.placeholderGeneral}
          placeholderTextColor={colors.textMuted}
          multiline
          maxLength={MAX_QUESTION}
          onSubmitEditing={() => onSend(input)}
        />
        {streaming ? (
          <Pressable style={[styles.sendBtn, styles.stopBtn]} onPress={stop} accessibilityRole="button" accessibilityLabel={ASK_COPY.stop}>
            <Ionicons name="stop" size={16} color={colors.textInverse} />
          </Pressable>
        ) : (
          <Pressable
            style={[styles.sendBtn, !canSend && styles.sendDisabled]}
            onPress={() => onSend(input)}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="Send"
          >
            <Ionicons name="arrow-up" size={20} color={colors.textInverse} />
          </Pressable>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

/** The item this conversation is about: its photo, name, brand and state. */
function ItemHeader({ record, onChange }: { record: string; onChange: () => void }) {
  const { asset, loading, error } = useAssetDetail(record);
  const name = asset?.product?.name ?? asset?.name ?? ASK_COPY.itemFallback(record);
  const brand = asset?.product?.brand;
  const state = asset && Object.prototype.hasOwnProperty.call(REGISTRY_STATE_WORDS, asset.stateCode)
    ? REGISTRY_STATE_WORDS[asset.stateCode]
    : null;
  const meta = loading ? ASK_COPY.loadingItem : [brand, state].filter(Boolean).join(" · ") || ASK_COPY.recordLine(record);

  return (
    <View style={styles.itemWrap}>
      <View style={styles.item}>
        <View style={styles.itemThumb}>
          <AssetImage uri={asset ? detailImageUri(asset) : undefined} recyclingKey={record} style={styles.itemImage} fallbackIconSize={24} />
        </View>
        <View style={styles.itemText}>
          <Text style={styles.itemName} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.itemMeta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Pressable onPress={onChange} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${ASK_COPY.change} item`}>
          <Text style={styles.link}>{ASK_COPY.change}</Text>
        </Pressable>
      </View>
      <View style={styles.noteRow}>
        <Ionicons name="information-circle-outline" size={15} color={colors.textMuted} />
        <Text style={styles.note}>{error && !asset ? ASK_COPY.itemNotLoaded : ASK_COPY.recordNote}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  itemWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    ...shadow.card,
  },
  itemThumb: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  itemImage: { width: "100%", height: "100%" },
  itemText: { flex: 1, gap: 2 },
  itemName: { fontSize: 16, fontWeight: "700", color: colors.text },
  itemMeta: { fontSize: 14, color: colors.textMuted },
  link: { fontSize: 15, fontWeight: "700", color: colors.accent, paddingHorizontal: 4 },
  noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingHorizontal: 2 },
  note: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  generalHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  generalNote: { flex: 1, fontSize: 14, color: colors.textMuted },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20, gap: 14 },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 5,
    borderColor: toneRgba("brand", 0.12),
  },
  emptyTitle: { fontSize: 21, fontWeight: "800", color: colors.text, textAlign: "center", letterSpacing: -0.3 },
  suggestions: { gap: 8, width: "100%", marginTop: 4 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  chipPressed: { backgroundColor: colors.accentDim, borderColor: tones.brand.line },
  chipText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
  list: { paddingHorizontal: 14, paddingVertical: 12 },
  busy: { textAlign: "center", fontSize: 13, color: colors.textMuted, paddingVertical: 4 },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 17,
    maxHeight: 120,
    minHeight: 44,
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  stopBtn: { backgroundColor: colors.text },
  sendDisabled: { opacity: 0.35 },
});
