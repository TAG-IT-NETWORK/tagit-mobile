import type { NavigatorScreenParams } from "@react-navigation/native";
import type { SunData } from "../types/nfc";

/**
 * Tap-tab stack — the original verify flow. Kept under the name
 * `RootStackParamList` so the existing Home/Result/History screens need no
 * changes. Aliased as `TapStackParamList` for clarity in new code.
 */
export type RootStackParamList = {
  Home: undefined;
  /**
   * The result screen runs the check itself (TAP-T11): it opens the moment a
   * tag is read and shows the checking state. `record` is the developer demo:
   * a look-up by number, with no tag involved.
   */
  Result: {
    check: { kind: "tag"; sun: SunData } | { kind: "record"; record: string };
  };
  History: undefined;
};

export type TapStackParamList = RootStackParamList;

/** Vault tab stack. */
export type VaultStackParamList = {
  VaultList: undefined;
  AssetDetail: { tokenId: string; refresh?: number };
  Transfer: { tokenId: string; assetName?: string };
  OwnerAction: { tokenId: string; assetName?: string; action: import("../owner-actions/message").OwnerActionKind };
};

/** Ask tab stack. Optionally grounded on a specific asset. */
export type AskStackParamList = {
  Chat: { assetTokenId?: string } | undefined;
};

/** Agents tab stack — read-only directory of TAG IT's network agents. */
export type AgentsStackParamList = {
  AgentsList: undefined;
  AgentDetail: { agent: import("../agents/types").AgentSummary };
};

/** Profile tab stack — wallet + settings, reachable from every tab. */
export type ProfileStackParamList = {
  Profile: undefined;
  Receive: undefined;
};

/** Bottom-tab navigator. */
export type RootTabParamList = {
  Vault: undefined;
  /** A tap link that opened the app lands on the Tap tab's Result screen (TAP-T12). */
  Tap: NavigatorScreenParams<RootStackParamList> | undefined;
  Agents: undefined;
  Ask: undefined;
  Profile: undefined;
};
