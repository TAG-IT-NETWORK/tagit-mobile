/**
 * Changing what the phone keeps about the email account. Every change goes
 * through here, so the copy of that account's items (the My items cache in
 * src/vault) always leaves the phone together with its address
 * (SEC-RESET-002 section 13: sign out removes the kept address).
 *
 * No React, no provider code: plain functions over the two stores.
 */
import type { Address } from "viem";
import { ownerKey, useVaultStore } from "../vault/store";
import { useWalletStore } from "../wallet/store";
import { withdrawEmailSigner } from "./signing";
import { useAccountStore } from "./store";

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Drops the cached items of an address that is no longer the email account.
 * This phone's own address is left alone. A list that is being fetched right
 * now would write itself back when it lands, so it is dropped once more then.
 */
function dropItems(address: string): void {
  const phone = useWalletStore.getState().activeAddress;
  if (phone && same(phone, address)) return;

  const stillGone = () => {
    const kept = useAccountStore.getState().address;
    return !(kept && same(kept, address));
  };
  const key = ownerKey(address);
  useVaultStore.getState().clearOwner(address);
  if (!useVaultStore.getState().refreshing[key]) return;
  const stop = useVaultStore.subscribe((state) => {
    if (state.refreshing[key]) return;
    stop();
    if (stillGone()) useVaultStore.getState().clearOwner(address);
  });
}

/** Keep the address of the signed-in person's account, and no other. */
export function keepAddress(address: Address): void {
  const previous = useAccountStore.getState().address;
  if (previous && same(previous, address)) return;
  useAccountStore.getState().setAddress(address);
  if (previous) dropItems(previous);
}

/**
 * The address and that account's items leave the phone. So does the way to
 * sign with that account (./signing), at once: after Sign out is pressed,
 * nothing can be signed with the email account, whether or not the sign-in
 * provider has confirmed the sign-out yet.
 */
export function forgetAddress(): void {
  withdrawEmailSigner();
  const previous = useAccountStore.getState().address;
  if (previous === null) return;
  useAccountStore.getState().clear();
  dropItems(previous);
}

/**
 * The person pressed Sign out. The address and items leave the phone at once,
 * whether or not the provider can be reached. The flag makes sure a stored
 * session that comes back later is ended instead of signing them in again.
 */
export function beginSignOut(): void {
  useAccountStore.getState().setSignOutPending(true);
  forgetAddress();
}

/** The provider confirmed there is no session, or the person signed in anew. */
export function signOutSettled(): void {
  if (useAccountStore.getState().signOutPending) useAccountStore.getState().setSignOutPending(false);
}

/**
 * A new sign-in that failed while a sign-out was still waiting: keep waiting,
 * exactly as after Sign out was pressed. While the code was being checked the
 * old session may have shown through, so its address and its way to sign are
 * taken off the phone again.
 */
export function signOutStillPending(): void {
  useAccountStore.getState().setSignOutPending(true);
  forgetAddress();
}
