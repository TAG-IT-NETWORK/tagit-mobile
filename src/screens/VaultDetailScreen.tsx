import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { NavigationProp } from "@react-navigation/native";
import { useAssetDetail } from "../vault/useVault";
import { useOnChainOwner } from "../vault/useOnChainOwner";
import { detailImageUri } from "../vault/display";
import { AssetImage } from "../components/AssetImage";
import { usePhotoRatio } from "../hooks/usePhotoRatio";
import { useWallet } from "../wallet/useWallet";
import { useAccountStore } from "../account/store";
import { ItemServices } from "../components/ItemServices";
import { ProvenanceTimeline, historyWhen } from "../components/ProvenanceTimeline";
import { OwnerActionsPanel } from "../components/OwnerActionsPanel";
import { historyLines } from "../vault/history";
import { stateColor, stateLabel } from "../vault/lifecycle";
import { STATE_CLAIMED } from "../wallet/transfer";
import { shortenAddress, shortenHash } from "../config/constants";
import { colors } from "../theme/colors";
import { spacing, radius, fontSize } from "../theme/spacing";
import type { RootTabParamList, VaultStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<VaultStackParamList, "AssetDetail">;

export function VaultDetailScreen({ route, navigation }: Props) {
  const { tokenId, refresh } = route.params;
  const { asset, loading, error } = useAssetDetail(tokenId, refresh);
  // The photo's box takes the photo's own shape, so it is never cropped.
  const [heroRatio, onHeroSize] = usePhotoRatio(asset ? detailImageUri(asset) : undefined);
  const [techOpen, setTechOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const history = useMemo(() => historyLines(asset?.provenance ?? []), [asset?.provenance]);
  const { activeAddress } = useWallet();
  // The email account's address, for the Manage section only. Send below
  // stays with this phone's key: nothing is sent from the email account.
  const emailAddress = useAccountStore((s) => s.address);
  // Ownership gates read the chain: the API renders the owner truncated on
  // its public tier ("0x3Ed1…F113"), which can never equal a wallet address.
  const onChain = useOnChainOwner(tokenId, refresh);
  const owner = onChain?.owner ?? asset?.owner ?? "";
  const stateCode = onChain?.stateCode ?? asset?.stateCode ?? 0;

  // Transfer is offered only for a CLAIMED asset the ACTIVE wallet actually
  // owns (so it can sign). When a DEV_OWNER override shows someone else's
  // vault, the active wallet isn't the owner → no Send button (SEC model).
  const canTransfer =
    !!asset &&
    !!activeAddress &&
    stateCode === STATE_CLAIMED &&
    owner.toLowerCase() === activeAddress.toLowerCase();

  // Jump to the Ask tab, grounded on this item. `initial: false` keeps the
  // Ask tab's own first screen under the chat, so Back leads there.
  const askAboutThis = () => {
    navigation
      .getParent<NavigationProp<RootTabParamList>>()
      ?.navigate("Ask", { screen: "Chat", params: { assetTokenId: tokenId }, initial: false });
  };

  // The Tap tab checks the tag; the brand's pages then show there and here.
  // `pop`: back to its own first screen, not a second one over an old result.
  const goTap = () => {
    navigation.getParent<NavigationProp<RootTabParamList>>()?.navigate("Tap", { screen: "Home", pop: true });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (error || !asset) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? "Item not found"}</Text>
      </View>
    );
  }

  const badge = stateColor(asset.stateCode);
  const heroUri = detailImageUri(asset);
  const latest = history[history.length - 1];

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      <View
        style={[
          styles.hero,
          { aspectRatio: heroRatio },
        ]}
      >
        <AssetImage
          uri={heroUri}
          blurhash={asset.blurhash}
          recyclingKey={asset.tokenId}
          style={styles.image}
          fallbackIconSize={64}
          onSize={onHeroSize}
        />
      </View>

      <View style={styles.titleRow}>
        <Text style={styles.title}>{asset.name ?? `Item ${asset.tokenId}`}</Text>
        <View style={[styles.badge, { backgroundColor: badge + "22", borderColor: badge }]}>
          <Text style={[styles.badgeText, { color: badge }]}>{stateLabel(asset.stateCode)}</Text>
        </View>
      </View>

      {asset.description ? <Text style={styles.description}>{asset.description}</Text> : null}

      <ItemServices tokenId={asset.tokenId} stateCode={stateCode} restricted={asset.restricted} onTap={goTap} />

      <Pressable
        onPress={askAboutThis}
        style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.85 }]}
      >
        <Ionicons name="sparkles" size={18} color={colors.textInverse} />
        <Text style={styles.askText}>Ask about this item</Text>
      </Pressable>

      {canTransfer ? (
        <Pressable
          onPress={() => navigation.navigate("Transfer", { tokenId: asset.tokenId, assetName: asset.name })}
          style={({ pressed }) => [styles.sendBtn, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="paper-plane-outline" size={18} color={colors.text} />
          <Text style={styles.sendText}>Give to someone</Text>
        </Pressable>
      ) : null}

      <OwnerActionsPanel
        tokenId={asset.tokenId}
        stateCode={stateCode}
        owner={owner}
        activeAddress={activeAddress}
        emailAddress={emailAddress}
        onAction={(action, account) =>
          navigation.navigate("OwnerAction", { tokenId: asset.tokenId, assetName: asset.name, action, account })
        }
        onAskToClear={(account) =>
          navigation.navigate("AskToClear", { tokenId: asset.tokenId, assetName: asset.name, account })
        }
      />

      {asset.attributes && asset.attributes.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Details</Text>
          <View style={styles.attrs}>
            {asset.attributes.map((a, i) => (
              <View key={`${a.trait_type}-${i}`} style={styles.attr}>
                <Text style={styles.attrType}>{a.trait_type}</Text>
                <Text style={styles.attrValue}>{String(a.value)}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Closed by default: the last step says where the item stands. */}
      <Pressable
        onPress={() => setHistoryOpen((o) => !o)}
        style={styles.historyToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: historyOpen }}
      >
        <View style={styles.historyHead}>
          <Text style={styles.historyTitle}>History</Text>
          {!historyOpen ? (
            <Text style={styles.historyLatest}>
              {latest ? `${latest.text} · ${historyWhen(latest)}` : "No history available yet."}
            </Text>
          ) : null}
        </View>
        <Ionicons name={historyOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
      </Pressable>
      {historyOpen ? <ProvenanceTimeline lines={history} /> : null}

      {/* The record's technical facts, closed by default (as on the check result). */}
      <Pressable
        onPress={() => setTechOpen((o) => !o)}
        style={styles.techToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: techOpen }}
      >
        <Text style={styles.historyTitle}>Technical details</Text>
        <Ionicons name={techOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
      </Pressable>
      {techOpen ? (
        <View style={styles.facts}>
          <Fact label="Record number" value={asset.tokenId} />
          <Fact label="Owner" value={shortenAddress(owner)} />
          {asset.tagHash ? <Fact label="Tag ID" value={shortenHash(asset.tagHash)} /> : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
  error: { color: colors.error, fontSize: fontSize.md },
  hero: {
    aspectRatio: 1,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: { width: "100%", height: "100%" },
  historyToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.xl, paddingVertical: spacing.sm, gap: spacing.md },
  historyHead: { flex: 1, gap: 2 },
  // A heading beside its arrow: no margin under it, so the two line up.
  historyTitle: { color: colors.text, fontSize: fontSize.lg, fontWeight: "700" },
  historyLatest: { color: colors.textMuted, fontSize: fontSize.sm },
  techToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: spacing.sm, paddingVertical: spacing.sm },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: spacing.lg,
  },
  title: { color: colors.text, fontSize: fontSize.xl, fontWeight: "800", flex: 1 },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    borderWidth: 1,
  },
  badgeText: { fontSize: fontSize.sm, fontWeight: "700" },
  description: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: spacing.sm },
  askBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.primaryDim,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    marginTop: spacing.lg,
  },
  askText: { color: colors.textInverse, fontSize: fontSize.md, fontWeight: "700" },
  sendBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: spacing.md,
    marginTop: spacing.sm,
  },
  sendText: { color: colors.text, fontSize: fontSize.md, fontWeight: "700" },
  facts: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  fact: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
  },
  factLabel: { color: colors.textMuted, fontSize: fontSize.md },
  factValue: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
  section: { marginTop: spacing.xl },
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: "700",
    marginBottom: spacing.md,
  },
  attrs: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  attr: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  attrType: { color: colors.textMuted, fontSize: fontSize.xs, textTransform: "uppercase" },
  attrValue: { color: colors.text, fontSize: fontSize.md, fontWeight: "600" },
});
