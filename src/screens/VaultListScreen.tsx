import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useFocusEffect, useNavigation, type NavigationProp } from "@react-navigation/native";
import {
  View,
  Text,
  TextInput,
  FlatList,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useWallet } from "../wallet/useWallet";
import { ACCOUNT_COPY } from "../account/copy";
import { useEmailAccount } from "../account/session";
import { useAccountHydrated, useAccountStore } from "../account/store";
import { useMyItems } from "../account/useMyItems";
import { availableStates, filterAssets, isRetired, type StateFilter } from "../vault/filter";
import { AssetCard } from "../components/AssetCard";
import { OnboardingScreen } from "./OnboardingScreen";
import { DEV_OWNER } from "../config/env";
import { STATE_DISPLAY_NAMES } from "../config/constants";
import { colors } from "../theme/colors";
import { spacing, radius, fontSize } from "../theme/spacing";
import type { RootTabParamList, VaultStackParamList } from "../navigation/types";

type Props = NativeStackScreenProps<VaultStackParamList, "VaultList">;

export function VaultListScreen({ navigation }: Props) {
  const { activeAddress, createEmbedded, connect, walletConnectAvailable, restore, restored, status, error: walletError } =
    useWallet();

  // Restore a previously-created wallet on first mount (once per mount; the
  // Vault tab stays mounted for the app's lifetime under the bottom-tab
  // navigator). A failed restore keeps restored=false and surfaces retry —
  // it must NOT fall through to onboarding (key-overwrite race, SEC model).
  useEffect(() => {
    if (!restored && status !== "connecting") void restore();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The wallet address is no longer shown here: shoppers see My items, and
  // the address lives in Profile → Developer info.

  // The items of this phone's key and, when signed in, of the email account
  // (src/account/useMyItems; the dev override lives there now). Cache-first
  // (META-T38): the persisted per-owner list renders instantly; refresh() is
  // a background conditional refetch (ETag; 304 = no-op).
  const emailAccount = useEmailAccount();
  const emailAddress = useAccountStore((s) => s.address);
  // Until the kept address has been read from disk, "no email account" is
  // not known: the first-run screen must wait for it.
  const accountHydrated = useAccountHydrated();
  const tabs = useNavigation<NavigationProp<RootTabParamList>>();
  const { assets, marks, loading, refreshing, error, refresh } = useMyItems();

  // Client-side search + state filter over the fetched list.
  const [query, setQuery] = useState("");
  const [stateFilter, setStateFilter] = useState<StateFilter>("ALL");
  const filtered = useMemo(
    () => filterAssets(assets, query, stateFilter),
    [assets, query, stateFilter],
  );
  const chipStates = useMemo(() => availableStates(assets), [assets]);
  // Retired (recycled) items are left out of "All"; the Retired chip shows them.
  const retiredCount = useMemo(() => assets.filter(isRetired).length, [assets]);
  const showRetired = () => {
    setQuery("");
    setStateFilter("RECYCLED");
  };
  // A selected state can disappear from the list (e.g. the last CLAIMED asset
  // was transferred away) — fall back to ALL instead of a stuck-empty vault.
  useEffect(() => {
    if (stateFilter !== "ALL" && !chipStates.includes(stateFilter)) setStateFilter("ALL");
  }, [chipStates, stateFilter]);

  // Re-query when returning to the Vault (e.g. after a transfer) so a
  // just-sent asset drops out of the list without a manual pull-to-refresh.
  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  // A person signed in with email has items to show without a key on this
  // phone: the first-run screens below are for someone with neither.
  if (!activeAddress && !emailAddress && !DEV_OWNER) {
    // Keystore read failed: offer retry, never onboarding — "Create my wallet"
    // over an unread existing key would overwrite it permanently.
    if (!restored && status === "error") {
      return (
        <View style={styles.center}>
          <Text style={styles.error}>{walletError ?? "Couldn't open this phone's secure storage."}</Text>
          <Text style={styles.hint} onPress={() => void restore()}>
            Tap to retry
          </Text>
        </View>
      );
    }
    // Restore still in flight: hold on a spinner until we know whether a
    // wallet exists, and whether an email account is kept on this phone.
    if (!restored || !accountHydrated) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      );
    }
    return (
      <OnboardingScreen
        onCreateEmbedded={createEmbedded}
        onConnectExternal={walletConnectAvailable ? connect : undefined}
        onSignInWithEmail={
          emailAccount.available
            ? () => tabs.navigate("Profile", { screen: "SignIn", initial: false })
            : undefined
        }
      />
    );
  }

  if (loading && assets.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  // The email account's items are on screen, but this phone's key could not
  // be read: say so and offer the same retry as the full-screen case above.
  // Never onboarding here either.
  const phoneKeyNotice =
    !activeAddress && !DEV_OWNER && !restored && status === "error" ? (
      <Pressable onPress={() => void restore()} style={styles.notice} accessibilityRole="button">
        <Text style={styles.noticeText}>{ACCOUNT_COPY.items.phoneKeyError}</Text>
        <Text style={styles.noticeRetry}>{ACCOUNT_COPY.items.retry}</Text>
      </Pressable>
    ) : null;

  if (error && assets.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error}</Text>
        <Text style={styles.hint} onPress={refresh}>
          Tap to retry
        </Text>
      </View>
    );
  }

  if (assets.length === 0) {
    return (
      <View style={styles.center}>
        {phoneKeyNotice}
        <Text style={styles.empty}>No items yet.</Text>
        <Text style={styles.hint}>Tap an item's tag to claim it.</Text>
      </View>
    );
  }

  const clearFilters = () => {
    setQuery("");
    setStateFilter("ALL");
  };

  return (
    <View style={styles.screen}>
      {phoneKeyNotice}
      {/* Search and filters stay put; the cards pass under the line below them. */}
      <View style={styles.controls}>
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search name or number"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search items"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery("")} hitSlop={14} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        {(chipStates.length >= 2 || retiredCount > 0) && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            style={styles.chipsRow}
            contentContainerStyle={styles.chipsContent}
          >
            {(["ALL", ...chipStates] as StateFilter[]).map((s) => {
              const selected = stateFilter === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setStateFilter(s)}
                  style={[styles.chip, selected && styles.chipSelected]}
                  hitSlop={{ top: 4, bottom: 4 }}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {s === "ALL" ? "All" : STATE_DISPLAY_NAMES[s]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(a) => a.tokenId}
        numColumns={2}
        style={styles.listView}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />
        }
        ListEmptyComponent={
          stateFilter === "ALL" && !query.trim() && retiredCount > 0 ? (
            <View style={styles.noMatches}>
              <Text style={styles.empty}>All your items are retired.</Text>
              <Pressable onPress={showRetired} hitSlop={8} accessibilityRole="button">
                <Text style={styles.hint}>Show retired items</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.noMatches}>
              <Text style={styles.empty}>No matching items.</Text>
              {stateFilter === "ALL" && retiredCount > 0 ? (
                // The search may match a retired item: look there, same search.
                <Pressable onPress={() => setStateFilter("RECYCLED")} hitSlop={8} accessibilityRole="button">
                  <Text style={[styles.hint, styles.retiredLink]}>Search retired items</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={clearFilters} hitSlop={8} accessibilityRole="button">
                <Text style={styles.hint}>Clear search & filters</Text>
              </Pressable>
            </View>
          )
        }
        ListFooterComponent={
          stateFilter === "ALL" && retiredCount > 0 && filtered.length > 0 ? (
            <Pressable onPress={showRetired} hitSlop={8} accessibilityRole="button" style={styles.retiredNote}>
              <Text style={styles.hint}>
                {retiredCount === 1 ? "1 retired item is hidden." : `${retiredCount} retired items are hidden.`}{" "}
                <Text style={styles.retiredLink}>Show</Text>
              </Text>
            </Pressable>
          ) : null
        }
        renderItem={({ item }) => (
          <AssetCard
            asset={item}
            accountLabel={marks ? ACCOUNT_COPY.label[item.account] : undefined}
            onPress={() => navigation.navigate("AssetDetail", { tokenId: item.tokenId })}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
    padding: spacing.lg,
  },
  // Space under the buttons and a hairline, so a card sliding up never touches
  // them. Never squeezed by the list below.
  controls: {
    flexShrink: 0,
    paddingBottom: spacing.sm + spacing.xs,
    backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceLight,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    // Align with the card grid edge: list padding (8) + card margin (4).
    marginHorizontal: spacing.sm + spacing.xs,
    marginTop: spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: fontSize.md,
    color: colors.text,
    paddingVertical: spacing.sm + 2,
  },
  // Never squeezed: a ScrollView may shrink by default, and a long list below
  // took a few pixels off this row, cutting off the bottom of its buttons.
  chipsRow: { flexGrow: 0, flexShrink: 0, marginTop: spacing.sm },
  // The list takes the space that is left, instead of claiming its full height.
  listView: { flex: 1 },
  chipsContent: { paddingHorizontal: spacing.sm + spacing.xs, gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 36,
    justifyContent: "center",
  },
  chipSelected: {
    backgroundColor: colors.accentDim,
    borderColor: colors.accent,
  },
  chipText: { fontSize: fontSize.sm, color: colors.textSecondary, fontWeight: "600" },
  chipTextSelected: { color: colors.accent, fontWeight: "700" },
  list: { padding: spacing.sm, backgroundColor: colors.bg, flexGrow: 1 },
  retiredNote: { alignItems: "center", paddingVertical: spacing.md },
  retiredLink: { color: colors.accent, fontWeight: "700" },
  noMatches: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xl,
  },
  empty: { color: colors.text, fontSize: fontSize.lg, fontWeight: "600" },
  notice: {
    backgroundColor: colors.errorDim,
    borderColor: colors.errorLine,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginHorizontal: spacing.sm + spacing.xs,
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  noticeText: { color: colors.text, fontSize: fontSize.sm, lineHeight: 19 },
  noticeRetry: { color: colors.accent, fontSize: fontSize.sm, fontWeight: "700" },
  error: { color: colors.error, fontSize: fontSize.md, textAlign: "center" },
  hint: { color: colors.textMuted, fontSize: fontSize.sm, marginTop: spacing.sm },
});
