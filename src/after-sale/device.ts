import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { makePhoneValue } from "./device-id";

const KEY = "tagit-phone-id";

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/**
 * This phone's value for the one-time link store: the SHA-256 of a random id
 * that never leaves the phone (see device-id.ts). Ordinary app storage, not
 * the key store: it opens nothing by itself, and the key store is for
 * src/wallet and src/account only.
 */
export const phoneValue = makePhoneValue({
  read: () => AsyncStorage.getItem(KEY),
  write: (id) => AsyncStorage.setItem(KEY, id),
  random: () => hex(Crypto.getRandomValues(new Uint8Array(32))),
  sha256: async (text) =>
    (
      await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text, {
        encoding: Crypto.CryptoEncoding.HEX,
      })
    ).toLowerCase(),
});
