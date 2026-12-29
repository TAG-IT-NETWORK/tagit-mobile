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
  /** `account`: which of the person's accounts holds the item and signs. Left out, it is this phone's. */
  OwnerAction: {
    tokenId: string;
    assetName?: string;
    action: import("../owner-actions/message").OwnerActionKind;
    account?: import("../account/accounts").AccountKind;
  };
  /** Ask the brand to clear a report on an item the person holds. `account` as above. */
  AskToClear: { tokenId: string; assetName?: string; account?: import("../account/accounts").AccountKind };
};

/**
 * Ask tab stack. AskHome offers the items to ask about (just checked, owned,
 * or a general question); Chat is one conversation, about one item when
 * `assetTokenId` is set. Other tabs open Chat directly with
 * `navigate("Ask", { screen: "Chat", params, initial: false })`, so Back
 * still lands on AskHome.
 */
export type AskStackParamList = {
  AskHome: undefined;
  /** `starter`: a question sent once when the conversation opens (from an agent). */
  Chat: { assetTokenId?: string; starter?: string } | undefined;
};

/**
 * Agents tab stack: the shopper's five agents (AgentsHome, Agent). The
 * read-only directory of the network's back-end agents (AgentsList,
 * AgentDetail) is reached from Profile → Developer info.
 */
export type AgentsStackParamList = {
  AgentsHome: undefined;
  Agent: { agent: import("../agents/helpers").AgentId };
  AgentsList: undefined;
  AgentDetail: { agent: import("../agents/types").AgentSummary };
};

/** Profile tab stack — wallet + settings, reachable from every tab. */
export type ProfileStackParamList = {
  Profile: undefined;
  /** Sign in with email (the email account). Also opened from the first-run screen. */
  SignIn: undefined;
  Receive: undefined;
  PhoneData: undefined;
};

/** Bottom-tab navigator. */
export type RootTabParamList = {
  Vault: NavigatorScreenParams<VaultStackParamList> | undefined;
  /** A tap link that opened the app lands on the Tap tab's Result screen (TAP-T12). */
  Tap: NavigatorScreenParams<RootStackParamList> | undefined;
  Agents: NavigatorScreenParams<AgentsStackParamList> | undefined;
  Ask: NavigatorScreenParams<AskStackParamList> | undefined;
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined;
};
