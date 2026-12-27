/**
 * The two accounts a person can have in this app, and how their items are
 * put in one list (SEC-RESET-002 section 13, design step 4):
 *
 *   - "phone": the key made on this phone (src/wallet);
 *   - "email": the account that belongs to the email they sign in with.
 *
 * Addresses only. Listing items by address is a public read and grants
 * nothing: what a person may do with an item is still decided by the item's
 * owner on record, checked where the action is.
 *
 * Flow B adds two small rules at the end of this file: which account holds
 * an item (so Manage shows, and the right account signs), and which address
 * signs for an account.
 */
import type { AssetSummary } from "../vault/types";

export type AccountKind = "phone" | "email";

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export interface Account {
  kind: AccountKind;
  address: string;
}

/** An item in My items, with the account that holds it. */
export type MyItem = AssetSummary & { account: AccountKind };

/**
 * The accounts to show, this phone's first. Signed out, the email account is
 * simply not there. The same address twice counts once.
 */
export function accountsFor(phone: string | null | undefined, email: string | null | undefined): Account[] {
  const accounts: Account[] = [];
  if (phone) accounts.push({ kind: "phone", address: phone });
  if (email && email.toLowerCase() !== phone?.toLowerCase()) accounts.push({ kind: "email", address: email });
  return accounts;
}

/** One list from the accounts' lists, in account order. An item is listed once. */
export function mergeItems(lists: ReadonlyArray<{ kind: AccountKind; assets: ReadonlyArray<AssetSummary> }>): MyItem[] {
  const seen = new Set<string>();
  const items: MyItem[] = [];
  for (const { kind, assets } of lists) {
    for (const asset of assets) {
      if (seen.has(asset.tokenId)) continue;
      seen.add(asset.tokenId);
      items.push({ ...asset, account: kind });
    }
  }
  return items;
}

/** Marks are worth showing only when there is more than one account. */
export function showsAccountMarks(accounts: ReadonlyArray<Account>): boolean {
  return accounts.length > 1;
}

/**
 * Which of the person's accounts holds an item, given the holder on record
 * (read from the registry, never from our API: see src/vault/useOnChainOwner).
 * Null when neither does: then there is nothing to manage. This phone's
 * account is asked first, as in `accountsFor`. It decides what the app
 * offers; the signer and the server each check the holder again.
 */
export function accountHolding(
  holder: string | null | undefined,
  phone: string | null | undefined,
  email: string | null | undefined,
): AccountKind | null {
  if (!holder || !ADDRESS.test(holder)) return null;
  const is = (address: string | null | undefined) => !!address && address.toLowerCase() === holder.toLowerCase();
  if (is(phone)) return "phone";
  if (is(email)) return "email";
  return null;
}

/** The address that signs for an account, or null when the person does not have that account here. */
export function addressOf(
  account: AccountKind,
  phone: string | null | undefined,
  email: string | null | undefined,
): string | null {
  const address = account === "phone" ? phone : account === "email" ? email : null;
  return address && ADDRESS.test(address) ? address : null;
}
