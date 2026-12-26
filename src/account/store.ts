/**
 * What this phone keeps about the email account: its address, and nothing
 * else (SEC-RESET-002 section 13, design step 3).
 *
 * The email itself is never written here, or anywhere else in this app's own
 * storage. The sign-in provider keeps its session in the phone's secure
 * storage through its own kit.
 *
 * The address is kept so My items still opens when the provider cannot be
 * reached. It is public: it grants nothing, and showing items by it is the
 * same public read as for any address.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Address } from "viem";

interface AccountState {
  /** The email account's address, or null when signed out. */
  address: Address | null;
  /** Called only with the address read from a signed-in session. */
  setAddress: (address: Address) => void;
  /** Sign-out, or a session that ended: the address leaves the phone. */
  clear: () => void;
}

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

/** Only an address is ever read back from disk; anything else is dropped. */
function storedAddress(persisted: unknown): Address | null {
  if (typeof persisted !== "object" || persisted === null) return null;
  const value = (persisted as { address?: unknown }).address;
  return typeof value === "string" && ADDRESS.test(value) ? (value as Address) : null;
}

export const useAccountStore = create<AccountState>()(
  persist(
    (set) => ({
      address: null,
      setAddress: (address) => set({ address }),
      clear: () => set({ address: null }),
    }),
    {
      name: "tagit-account",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ address: s.address }),
      migrate: (persisted) => ({ address: storedAddress(persisted) }),
      merge: (persisted, current) => ({ ...current, address: storedAddress(persisted) ?? current.address }),
    },
  ),
);
