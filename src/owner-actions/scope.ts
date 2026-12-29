/**
 * Where a signature made in this app counts (SEC-RESET-002 finding G2): the
 * chain, the registry on it and the server it is sent to. The server builds
 * the same three from its own settings (tagit-services
 * src/owner-actions/scoped-message.ts), so a signature meant for one of them
 * is worth nothing at another.
 *
 * All three come from this build, never from an answer or a screen.
 */
import { API_URL } from "../config/env";
import { BASE_SEPOLIA_CHAIN_ID, getAddresses } from "../onchain/addresses";

export interface MessageScope {
  chainId: number;
  /** The registry's address, lower case. */
  contract: string;
  host: string;
}

/** The host of an address, lower case, with its port when it names one. */
export const hostOf = (url: string): string =>
  url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").split(/[/?#]/)[0].toLowerCase();

export const MESSAGE_SCOPE: MessageScope = {
  chainId: BASE_SEPOLIA_CHAIN_ID,
  contract: getAddresses(BASE_SEPOLIA_CHAIN_ID).TAGITCore.toLowerCase(),
  host: hostOf(API_URL),
};
