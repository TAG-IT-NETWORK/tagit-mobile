/**
 * Owner-action message — MUST match tagit-services src/owner-actions/service.ts
 * byte for byte (the server rebuilds this string and verifies the signature
 * against it). Pure module: no React, no native deps, unit-tested against
 * golden vectors produced by the server implementation.
 *
 *   TAG IT owner action
 *   token: <tokenId>
 *   action: flag | list | delist | recycle | cancel-recycle
 *   params-sha256: <hex sha256 of canonical JSON params> | none
 *   ts: <unix ms>
 *
 * Asking the brand to clear a report ("request-clear", SEC-RESET-002 section
 * 11, flow B) is signed over a LONGER text that also names the chain, the
 * registry and the server (finding G2). Every new action uses that one. The
 * five above keep the shorter text, because released apps and the server
 * agree on it.
 *
 *   TAG IT owner action
 *   token: <tokenId>
 *   action: request-clear
 *   params-sha256: <hex sha256 of {"reason":"<one of three>"}>
 *   chain: <chain id>
 *   contract: <registry address, lower case>
 *   host: <server name>
 *   ts: <unix ms>
 */
import { sha256, stringToBytes } from "viem";
import { MESSAGE_SCOPE, type MessageScope } from "./scope";

export const OWNER_ACTIONS = ["flag", "list", "delist", "recycle", "cancel-recycle"] as const;
export type OwnerActionKind = (typeof OWNER_ACTIONS)[number];

/** Asks the brand to clear a report. It changes nothing by itself. */
export const REQUEST_CLEAR = "request-clear";
/** Everything this app can sign: the five actions, and the request. */
export type SignedKind = OwnerActionKind | typeof REQUEST_CLEAR;

/** The only three things an owner can say with a request. No free text. */
export const CLEAR_REASONS = ["found-it", "got-it-back", "reported-by-mistake"] as const;
export type ClearReason = (typeof CLEAR_REASONS)[number];

/** Server accepts a signed timestamp only inside this window (both sides). */
export const OWNER_TS_WINDOW_MS = 15 * 60_000;
/** Server-side default grace before an app-initiated recycle executes. */
export const RECYCLE_GRACE_HOURS = 24;

export const MESSAGE_PREFIX = "TAG IT owner action";

export type OwnerActionParams = Record<string, string | number | boolean | null | undefined>;

/** Server rule for a listing price: up to 12 integer + 6 decimal digits, > 0. */
export const PRICE_RE = /^\d{1,12}(\.\d{1,6})?$/;

/** Canonical JSON: sorted keys, empty/null/undefined dropped, no whitespace. */
export function canonicalParams(params: OwnerActionParams | undefined): string {
  const src = params ?? {};
  const keys = Object.keys(src)
    .filter((k) => src[k] !== undefined && src[k] !== null && src[k] !== "")
    .sort();
  if (keys.length === 0) return "";
  return JSON.stringify(Object.fromEntries(keys.map((k) => [k, src[k]])));
}

/** Lowercase hex sha256 of the canonical params, or "none" when empty. */
export function paramsDigest(params: OwnerActionParams | undefined): string {
  const json = canonicalParams(params);
  return json ? sha256(stringToBytes(json)).slice(2) : "none";
}

export function ownerActionMessage(
  tokenId: string | bigint,
  action: OwnerActionKind,
  params: OwnerActionParams | undefined,
  timestamp: number,
): string {
  return [
    MESSAGE_PREFIX,
    `token: ${tokenId.toString()}`,
    `action: ${action}`,
    `params-sha256: ${paramsDigest(params)}`,
    `ts: ${timestamp}`,
  ].join("\n");
}

/** The text signed to ask the brand to clear a report. */
export function clearRequestMessage(
  tokenId: string | bigint,
  reason: ClearReason,
  timestamp: number,
  scope: MessageScope = MESSAGE_SCOPE,
): string {
  return [
    MESSAGE_PREFIX,
    `token: ${tokenId.toString()}`,
    `action: ${REQUEST_CLEAR}`,
    `params-sha256: ${paramsDigest({ reason })}`,
    `chain: ${scope.chainId}`,
    `contract: ${scope.contract}`,
    `host: ${scope.host}`,
    `ts: ${timestamp}`,
  ].join("\n");
}

const CLEAR_DIGESTS = CLEAR_REASONS.map((reason) => `params-sha256: ${paramsDigest({ reason })}`);

/** Exactly that text, for one of the three reasons, and for THIS app's chain, registry and server. */
function isClearRequestMessage(lines: string[]): boolean {
  return (
    lines.length === 8 &&
    lines[0] === MESSAGE_PREFIX &&
    /^token: \d+$/.test(lines[1]) &&
    lines[2] === `action: ${REQUEST_CLEAR}` &&
    CLEAR_DIGESTS.includes(lines[3]) &&
    lines[4] === `chain: ${MESSAGE_SCOPE.chainId}` &&
    lines[5] === `contract: ${MESSAGE_SCOPE.contract}` &&
    lines[6] === `host: ${MESSAGE_SCOPE.host}` &&
    /^ts: \d+$/.test(lines[7])
  );
}

/**
 * Scope check used by the signer: the wallet signs ONLY strings in one of the
 * two exact shapes above, so the message-signing path can never be repurposed
 * for a permit, a login challenge or any other text a malicious screen might
 * feed it. The request to clear a report passes in the longer shape only.
 */
export function isOwnerActionMessage(message: string): boolean {
  const lines = message.split("\n");
  if (isClearRequestMessage(lines)) return true;
  return (
    lines.length === 5 &&
    lines[0] === MESSAGE_PREFIX &&
    /^token: \d+$/.test(lines[1]) &&
    OWNER_ACTIONS.some((a) => lines[2] === `action: ${a}`) &&
    /^params-sha256: ([0-9a-f]{64}|none)$/.test(lines[3]) &&
    /^ts: \d+$/.test(lines[4])
  );
}

/**
 * The action a message asks for, read from the message itself. Null for any
 * text that is not an owner-action message. Used where a check or a prompt
 * must follow what is about to be signed, and not what a screen says it is.
 */
export function ownerActionKindOf(message: string): SignedKind | null {
  if (!isOwnerActionMessage(message)) return null;
  const line = message.split("\n")[2];
  if (line === `action: ${REQUEST_CLEAR}`) return REQUEST_CLEAR;
  return OWNER_ACTIONS.find((a) => line === `action: ${a}`) ?? null;
}

/** The item a message is about, read the same way. */
export function ownerActionTokenId(message: string): string | null {
  if (!isOwnerActionMessage(message)) return null;
  return message.split("\n")[1].slice("token: ".length);
}
