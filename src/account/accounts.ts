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
 */
import type { AssetSummary } from "../vault/types";

export type AccountKind = "phone" | "email";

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
