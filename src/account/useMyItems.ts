/**
 * My items across the person's accounts: this phone's, and the email account
 * when signed in (SEC-RESET-002 section 13, design step 4).
 *
 * Two public reads by address, through the same cache-first store as before
 * (src/vault). Only addresses go to our servers from here: this file does not
 * read the email and has no way to.
 */
import { useCallback, useMemo } from "react";
import { DEV_OWNER } from "../config/env";
import { useOwnedAssets } from "../vault/useVault";
import { useWallet } from "../wallet/useWallet";
import { accountsFor, mergeItems, showsAccountMarks, type Account, type MyItem } from "./accounts";
import { useAccountStore } from "./store";

export interface MyItems {
  assets: MyItem[];
  accounts: Account[];
  /** True when there is more than one account, so items are worth marking. */
  marks: boolean;
  /** First load only: nothing cached yet for an account that is loading. */
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

export function useMyItems(): MyItems {
  const { activeAddress } = useWallet();
  const emailAddress = useAccountStore((s) => s.address);

  // Dev override (unchanged): show a known holder's items instead of the
  // person's own. It replaces both accounts.
  const accounts = useMemo<Account[]>(
    () => (DEV_OWNER ? [{ kind: "phone", address: DEV_OWNER }] : accountsFor(activeAddress, emailAddress)),
    [activeAddress, emailAddress],
  );
  const phoneAddress = accounts.find((a) => a.kind === "phone")?.address ?? null;
  const mailAddress = accounts.find((a) => a.kind === "email")?.address ?? null;

  const phone = useOwnedAssets(phoneAddress);
  const mail = useOwnedAssets(mailAddress);

  const assets = useMemo(
    () =>
      mergeItems([
        { kind: "phone", assets: phone.assets },
        { kind: "email", assets: mail.assets },
      ]),
    [phone.assets, mail.assets],
  );

  const { refresh: refreshPhone } = phone;
  const { refresh: refreshMail } = mail;
  const refresh = useCallback(() => {
    refreshPhone();
    refreshMail();
  }, [refreshPhone, refreshMail]);

  return {
    assets,
    accounts,
    marks: showsAccountMarks(accounts),
    loading: phone.loading || mail.loading,
    refreshing: phone.refreshing || mail.refreshing,
    error: phone.error ?? mail.error,
    refresh,
  };
}
