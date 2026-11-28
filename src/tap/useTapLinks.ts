import { useEffect, useRef } from "react";
import { Linking } from "react-native";
import type { NavigationContainerRefWithCurrent } from "@react-navigation/native";
import type { RootTabParamList } from "../navigation/types";
import { createTapLinkGate } from "./link";

/**
 * Opens the result screen when the phone hands the app a tap link (TAP-T12):
 * the address the app was opened with, and any that arrives while it is open.
 *
 * Every address goes through `parseTapLink` (src/tap/link.ts). One that is
 * not a tap link is ignored and the app stays where it was. One that is only
 * ever starts a check on the Tap tab; nothing else in the app listens to
 * incoming addresses.
 */
export function useTapLinks(
  navigation: NavigationContainerRefWithCurrent<RootTabParamList>,
  ready: boolean,
): void {
  const gate = useRef(createTapLinkGate()).current;

  useEffect(() => {
    if (!ready) return;
    const open = (url: unknown) => {
      const sun = gate(url);
      if (sun === null || !navigation.isReady()) return;
      navigation.navigate("Tap", { screen: "Result", params: { check: { kind: "tag", sun } } });
    };
    Linking.getInitialURL()
      .then(open)
      .catch(() => {});
    const subscription = Linking.addEventListener("url", (event) => open(event.url));
    return () => subscription.remove();
  }, [gate, navigation, ready]);
}
