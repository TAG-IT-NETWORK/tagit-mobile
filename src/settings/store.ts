/**
 * Settings that only live on this phone (nothing is sent anywhere).
 * Persisted with AsyncStorage, like the other stores.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface SettingsState {
  /** Small vibrations on a check result, a press of the check button, a copy. */
  haptics: boolean;
  setHaptics: (on: boolean) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      haptics: true,
      setHaptics: (haptics) => set({ haptics }),
    }),
    {
      name: "tagit-settings",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      partialize: (s) => ({ haptics: s.haptics }),
    },
  ),
);
