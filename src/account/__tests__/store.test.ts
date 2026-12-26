/**
 * What the phone keeps about the email account: its address, nothing else.
 * AsyncStorage is an in-memory stand-in (the node test environment has no
 * native module).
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
import { useAccountStore } from "../store";

const EMAIL_ACCOUNT = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868" as const;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(async () => {
  useAccountStore.setState({ address: null });
  await flush();
  await AsyncStorage.clear();
});

describe("the kept address", () => {
  it("starts signed out", () => {
    expect(useAccountStore.getState().address).toBeNull();
  });

  it("keeps the address, and only the address, on disk", async () => {
    useAccountStore.getState().setAddress(EMAIL_ACCOUNT);
    await flush();
    const raw = await AsyncStorage.getItem("tagit-account");
    expect(JSON.parse(raw as string)).toEqual({ state: { address: EMAIL_ACCOUNT }, version: 1 });
    expect(raw).not.toContain("@");
  });

  it("signing out removes the kept address, in memory and on disk", async () => {
    useAccountStore.getState().setAddress(EMAIL_ACCOUNT);
    await flush();
    useAccountStore.getState().clear();
    await flush();
    expect(useAccountStore.getState().address).toBeNull();
    const raw = await AsyncStorage.getItem("tagit-account");
    expect(JSON.parse(raw as string).state.address).toBeNull();
    expect(raw).not.toContain(EMAIL_ACCOUNT);
  });

  it("reads back an address from disk", async () => {
    await AsyncStorage.setItem("tagit-account", JSON.stringify({ state: { address: EMAIL_ACCOUNT }, version: 1 }));
    await useAccountStore.persist.rehydrate();
    expect(useAccountStore.getState().address).toBe(EMAIL_ACCOUNT);
  });

  it("drops anything on disk that is not an address", async () => {
    for (const bad of ["shopper@example.com", "0x1234", 42, { nested: true }, null]) {
      useAccountStore.setState({ address: null });
      await AsyncStorage.setItem("tagit-account", JSON.stringify({ state: { address: bad }, version: 1 }));
      await useAccountStore.persist.rehydrate();
      expect(useAccountStore.getState().address).toBeNull();
    }
  });
});
