import React from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { PHONE_DATA } from "../settings/phoneData";
import { colors } from "../theme/colors";

/** Profile → What this phone stores. Plain words, from src/settings/phoneData. */
export function PhoneDataScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.intro}>{PHONE_DATA.intro}</Text>
      {PHONE_DATA.stored.map((item) => (
        <View key={item.title} style={styles.item}>
          <Ionicons name={item.icon} size={22} color={colors.accent} style={styles.icon} />
          <View style={styles.text}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
        </View>
      ))}
      <Text style={styles.heading}>{PHONE_DATA.sentTitle}</Text>
      {PHONE_DATA.sent.map((line) => (
        <Text key={line} style={styles.bullet}>
          {`•  ${line}`}
        </Text>
      ))}
      <Text style={styles.more}>
        {PHONE_DATA.more}{" "}
        <Text style={styles.link} onPress={() => void Linking.openURL(PHONE_DATA.privacyUrl).catch(() => {})}>
          {PHONE_DATA.privacyLink}
        </Text>
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  intro: { fontSize: 16, lineHeight: 23, color: colors.textSecondary },
  item: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  icon: { marginTop: 2 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontWeight: "700", color: colors.text },
  body: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  heading: { marginTop: 8, fontSize: 13, fontWeight: "700", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  bullet: { fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  more: { marginTop: 4, fontSize: 15, lineHeight: 21, color: colors.textMuted },
  link: { color: colors.accent, fontWeight: "700" },
});
