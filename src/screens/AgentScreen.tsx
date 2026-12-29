import React, { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { BRAND_PAGE_COPY } from "../after-sale/copy";
import { stillFresh, useFreshTap } from "../after-sale/fresh-tap";
import { BrandPages } from "../components/BrandPages";
import { Button } from "../components/design/Button";
import { Card } from "../components/design/Card";
import { ItemChoices } from "../components/ItemChoices";
import { agentById, AGENTS_COPY } from "../agents/helpers";
import { ASK_COPY } from "../chat/copy";
import { checkedChoices, ownedChoices, type AskChoice } from "../chat/picker";
import { useHistory } from "../hooks/useHistory";
import { useMyItems } from "../account/useMyItems";
import { colors } from "../theme/colors";
import type { AgentsStackParamList, RootTabParamList } from "../navigation/types";

type Props = NativeStackScreenProps<AgentsStackParamList, "Agent">;

/**
 * One agent: what it does, and the items it can help with. For the item this
 * phone just tapped, a service agent shows the button to the brand's own
 * page, if the brand offers one. For any other item it opens that item's Ask
 * conversation with its question; the selling agent opens the item's own page,
 * where its owner sets the price and confirms (the agent itself changes
 * nothing).
 */
export function AgentScreen({ route, navigation }: Props) {
  const agent = agentById(route.params.agent);
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const { records, refresh } = useHistory();
  const { assets } = useMyItems();

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  React.useLayoutEffect(() => {
    if (agent) navigation.setOptions({ title: agent.name });
  }, [agent, navigation]);

  const checked = useMemo(
    () => (agent?.ownedOnly ? [] : checkedChoices(records, new Date())),
    [agent, records],
  );
  const owned = useMemo(
    () => ownedChoices(assets, new Set(checked.map((c) => c.record))),
    [assets, checked],
  );

  // The tap on hand, if this agent's page can be opened from it right now.
  // Looked at again on a timer, so the button goes when its ten minutes do.
  const tap = useFreshTap((s) => s.tap);
  const [, lookAgain] = useState(0);
  useFocusEffect(
    useCallback(() => {
      lookAgain((n) => n + 1);
      const timer = setInterval(() => lookAgain((n) => n + 1), 15_000);
      return () => clearInterval(timer);
    }, []),
  );

  if (!agent) return null;

  const ready =
    tap !== null && agent.page !== null && tap.pages.includes(agent.page) && stillFresh(tap, Date.now())
      ? tap
      : null;

  const open = (c: AskChoice) => {
    if (agent.question) {
      tabs.navigate("Ask", {
        screen: "Chat",
        params: { assetTokenId: c.record, starter: agent.question },
        initial: false,
      });
    } else {
      tabs.navigate("Vault", { screen: "AssetDetail", params: { tokenId: c.record }, initial: false });
    }
  };

  const nothing = checked.length === 0 && owned.length === 0;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Ionicons name={agent.icon} size={28} color={colors.accent} />
        </View>
        <Text style={styles.about}>{agent.about}</Text>
        {agent.tapLine && !ready ? (
          <View style={styles.soon}>
            <Ionicons name="phone-portrait-outline" size={16} color={colors.textMuted} />
            <Text style={styles.soonText}>{agent.tapLine}</Text>
          </View>
        ) : null}
      </View>

      {ready && agent.page ? (
        <Card innerStyle={styles.ready}>
          <Text style={styles.readyLine}>
            {BRAND_PAGE_COPY.justTapped}{" "}
            <Text style={styles.readyName}>{ready.name ?? BRAND_PAGE_COPY.thisItem}</Text>
          </Text>
          <BrandPages key={ready.cmac} tap={ready} pages={[agent.page]} first="primary" />
        </Card>
      ) : null}

      {nothing ? (
        <Card innerStyle={styles.empty}>
          <Text style={styles.emptyTitle}>{AGENTS_COPY.emptyTitle}</Text>
          <Text style={styles.emptyLine}>{agent.ownedOnly ? AGENTS_COPY.emptyOwnedLine : AGENTS_COPY.emptyLine}</Text>
          {agent.ownedOnly ? null : (
            <Button
              label={AGENTS_COPY.emptyAction}
              onPress={() => tabs.navigate("Tap", { screen: "Home" })}
              style={styles.emptyButton}
            />
          )}
        </Card>
      ) : null}

      {checked.length > 0 ? <ItemChoices title={ASK_COPY.justChecked} choices={checked} onOpen={open} /> : null}
      {owned.length > 0 ? <ItemChoices title={ASK_COPY.yourItems} choices={owned} onOpen={open} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 32, gap: 20 },
  head: { alignItems: "center", gap: 12, paddingTop: 8 },
  icon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accentDim,
    alignItems: "center",
    justifyContent: "center",
  },
  about: { fontSize: 16, lineHeight: 23, color: colors.textSecondary, textAlign: "center", maxWidth: 360 },
  soon: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
    backgroundColor: colors.surface,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    maxWidth: 380,
  },
  soonText: { flexShrink: 1, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  ready: { padding: 18, gap: 14 },
  readyLine: { fontSize: 15, lineHeight: 21, color: colors.textSecondary, textAlign: "center" },
  readyName: { fontWeight: "700", color: colors.text },
  empty: { alignItems: "center", padding: 24, gap: 8 },
  emptyTitle: { fontSize: 20, fontWeight: "800", color: colors.text },
  emptyLine: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: "center" },
  emptyButton: { alignSelf: "stretch", marginTop: 10 },
});
