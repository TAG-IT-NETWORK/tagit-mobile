/**
 * What this phone keeps about the email account (SEC-RESET-002 section 13,
 * design step 3): its address, and one yes-or-no flag, "the person pressed
 * Sign out and the sign-in provider has not confirmed it yet".
 *
 * The email itself is never written here, or anywhere else in this app's own
 * storage. The sign-in provider keeps its session in the phone's secure
 * storage through its own kit.
 *
 * The address is kept so My items still opens when the provider cannot be
 * reached. It is public: it grants nothing, and showing items by it is the
 * same public read as for any address. Use ./kept to change it: those
 * functions also drop the copy of the account's items.
 */
import { useEffect, useState } from "react";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Address } from "viem";

interface AccountState {
  /** The email account's address, or null when signed out. */
  address: Address | null;
  /** Sign out was pressed and is not confirmed yet: a session that comes back is ended. */
  signOutPending: boolean;
  setAddress: (address: Address) => void;
  clear: () => void;
  setSignOutPending: (pending: boolean) => void;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Only an address and a flag are ever read back from disk; anything else is dropped. */
function stored(persisted: unknown): { address: Address | null; signOutPending: boolean } {
  const value = typeof persisted === "object" && persisted !== null ? (persisted as Record<string, unknown>) : {};
  return {
    address: typeof value.address === "string" && ADDRESS.test(value.address) ? (value.address as Address) : null,
    signOutPending: value.signOutPending === true,
  };
}

export const useAccountStore = create<AccountState>()(
  persist(
    (set) => ({
      address: null,
      signOutPending: false,
      setAddress: (address) => set({ address }),
      clear: () => set({ address: null }),
      setSignOutPending: (signOutPending) => set({ signOutPending }),
    }),
    {
      name: "tagit-account",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ address: s.address, signOutPending: s.signOutPending }),
      migrate: (persisted) => stored(persisted),
      merge: (persisted, current) => {
        const disk = stored(persisted);
        return {
          ...current,
          address: disk.address ?? current.address,
          signOutPending: disk.signOutPending || current.signOutPending,
        };
      },
    },
  ),
);

/**
 * True once the kept address has been read from disk. Until then "no email
 * account" is not known, and the first-run screen must not show.
 */
export function useAccountHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useAccountStore.persist.hasHydrated());
  useEffect(() => {
    const done = useAccountStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useAccountStore.persist.hasHydrated());
    return done;
  }, []);
  return hydrated;
}
