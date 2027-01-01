import React, { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { BRAND_PAGE_COPY } from "../after-sale/copy";
import { useFreshTap } from "../after-sale/fresh-tap";
import { ITEM_SERVICES_COPY, itemServicesView } from "../vault/services";
import { BrandPages } from "./BrandPages";
import { Button } from "./design/Button";
import { Card } from "./design/Card";
import { colors } from "../theme/colors";

/**
 * The brand's own pages, on the item's page in My items: the same buttons as
 * on the check result, for the same tap. Without a tap of this item in hand
 * it says so and leads to the Tap tab; it reads no tag and asks the server
 * nothing itself.
 */
export function ItemServices({
  tokenId,
  stateCode,
  restricted,
  onTap,
}: {
  tokenId: string;
  stateCode: number;
  /** The owner keeps this item private. */
  restricted?: boolean;
  /** Open the Tap tab. */
  onTap: () => void;
}) {
  const tap = useFreshTap((s) => s.tap);
  // Looked at again on a timer, so the buttons go when their ten minutes do.
  const [, lookAgain] = useState(0);
  useFocusEffect(
    useCallback(() => {
      lookAgain((n) => n + 1);
      const timer = setInterval(() => lookAgain((n) => n + 1), 15_000);
      return () => clearInterval(timer);
    }, []),
  );

  const view = itemServicesView(tap, { tokenId, stateCode, restricted }, Date.now());
  if (view.kind === "hidden") return null;

  return (
    <View style={styles.wrap}>
      <Card innerStyle={styles.card}>
        <Text style={styles.title} accessibilityRole="header">
          {BRAND_PAGE_COPY.title}
        </Text>
        {view.kind === "ready" ? (
          <BrandPages key={view.tap.cmac} tap={view.tap} pages={view.tap.pages} />
        ) : view.kind === "tapped" ? (
          <Text style={styles.line}>{ITEM_SERVICES_COPY.tapped}</Text>
        ) : (
          <>
            <Text style={styles.line}>{ITEM_SERVICES_COPY.tapFirst}</Text>
            <Button label={ITEM_SERVICES_COPY.tapButton} icon="phone-portrait-outline" kind="secondary" onPress={onTap} />
          </>
        )}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 24 },
  card: { padding: 18, gap: 12 },
  title: { fontSize: 17, fontWeight: "700", color: colors.text, textAlign: "center" },
  line: { fontSize: 15, lineHeight: 21, color: colors.textSecondary, textAlign: "center" },
});
