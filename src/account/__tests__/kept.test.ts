/**
 * The address kept on the phone and the copy of that account's items always
 * leave together (SEC-RESET-002 section 13: sign out removes the kept
 * address). AsyncStorage is an in-memory stand-in.
 */
jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: jest.fn(async (k: string) => {
        delete store[k];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

import AsyncStorage from "@react-native-async-storage/async-storage";
import { ownerKey, useVaultStore } from "../../vault/store";
import type { AssetSummary } from "../../vault/types";
import { useWalletStore } from "../../wallet/store";
import { beginSignOut, forgetAddress, keepAddress, signOutSettled, signOutStillPending } from "../kept";
import { useAccountStore } from "../store";

const PHONE = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113" as const;
const PERSON_A = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868" as const;
const PERSON_B = "0x1804c8AB1F12E6bbf3894d4083f33e07309d1f38" as const;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const item = (tokenId: string, owner: string): AssetSummary => ({
  tokenId,
  owner,
  stateCode: 4,
  lifecycleState: "CLAIMED",
  timestamp: 1_700_000_000,
});

const cache = (owner: string, ids: string[]) =>
  useVaultStore.setState((s) => ({
    byOwner: { ...s.byOwner, [ownerKey(owner)]: { assets: ids.map((id) => item(id, owner)), fetchedAt: 1 } },
  }));

const cachedOwners = () => Object.keys(useVaultStore.getState().byOwner).sort();

beforeEach(async () => {
  useAccountStore.setState({ address: null, signOutPending: false });
  useVaultStore.setState({ byOwner: {}, refreshing: {}, errors: {} });
  useWalletStore.setState({ activeAddress: PHONE });
  await flush();
  await AsyncStorage.clear();
  cache(PHONE, ["36"]);
});

describe("keeping the signed-in person's address", () => {
  it("keeps it, and leaves this phone's items alone", () => {
    keepAddress(PERSON_A);
    expect(useAccountStore.getState().address).toBe(PERSON_A);
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });

  it("a second person replaces the first: the first person's address and items go", () => {
    keepAddress(PERSON_A);
    cache(PERSON_A, ["66", "67"]);
    keepAddress(PERSON_B);
    expect(useAccountStore.getState().address).toBe(PERSON_B);
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });

  it("the same address again changes nothing", () => {
    keepAddress(PERSON_A);
    cache(PERSON_A, ["66"]);
    keepAddress(PERSON_A.toLowerCase() as typeof PERSON_A);
    expect(useAccountStore.getState().address).toBe(PERSON_A);
    expect(cachedOwners()).toEqual([ownerKey(PERSON_A), ownerKey(PHONE)].sort());
  });
});

describe("forgetting the address", () => {
  it("removes the address and that account's items, in memory and on disk", async () => {
    keepAddress(PERSON_A);
    cache(PERSON_A, ["66", "67"]);
    await flush();
    forgetAddress();
    await flush();

    expect(useAccountStore.getState().address).toBeNull();
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
    const account = (await AsyncStorage.getItem("tagit-account")) as string;
    const items = (await AsyncStorage.getItem("tagit-vault")) as string;
    expect(account).not.toContain(PERSON_A);
    expect(items.toLowerCase()).not.toContain(PERSON_A.toLowerCase());
    expect(items.toLowerCase()).toContain(PHONE.toLowerCase());
  });

  it("never drops this phone's own items, even if the two addresses are the same", () => {
    useAccountStore.setState({ address: PHONE });
    forgetAddress();
    expect(useAccountStore.getState().address).toBeNull();
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });

  it("drops a list that was still being fetched when it lands", () => {
    keepAddress(PERSON_A);
    const key = ownerKey(PERSON_A);
    useVaultStore.setState((s) => ({ refreshing: { ...s.refreshing, [key]: true } }));
    forgetAddress();
    // The fetch lands and writes the list back, as the store's refresh does.
    cache(PERSON_A, ["66"]);
    expect(cachedOwners()).toContain(key);
    useVaultStore.setState((s) => ({ refreshing: { ...s.refreshing, [key]: false } }));
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });

  it("keeps a list that lands after the same person signed in again", () => {
    keepAddress(PERSON_A);
    const key = ownerKey(PERSON_A);
    useVaultStore.setState((s) => ({ refreshing: { ...s.refreshing, [key]: true } }));
    forgetAddress();
    keepAddress(PERSON_A);
    cache(PERSON_A, ["66"]);
    useVaultStore.setState((s) => ({ refreshing: { ...s.refreshing, [key]: false } }));
    expect(cachedOwners()).toEqual([key, ownerKey(PHONE)].sort());
  });

  it("does nothing when no address is kept", () => {
    forgetAddress();
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });
});

describe("pressing Sign out", () => {
  it("takes the address and items off the phone at once, and notes that the session must end", () => {
    keepAddress(PERSON_A);
    cache(PERSON_A, ["66"]);
    beginSignOut();
    expect(useAccountStore.getState()).toMatchObject({ address: null, signOutPending: true });
    expect(cachedOwners()).toEqual([ownerKey(PHONE)]);
  });

  it("notes it even with no address kept, so a session that comes back is still ended", () => {
    beginSignOut();
    expect(useAccountStore.getState().signOutPending).toBe(true);
  });

  it("is settled once the provider confirms, and waits again after a failed new sign-in", () => {
    beginSignOut();
    signOutSettled();
    expect(useAccountStore.getState().signOutPending).toBe(false);
    signOutStillPending();
    expect(useAccountStore.getState().signOutPending).toBe(true);
  });
});
