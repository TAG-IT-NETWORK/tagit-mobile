/**
 * Ask (AI chat) store — Zustand, persisted to AsyncStorage. One conversation
 * per item (see ./threads): a question about one item never carries another
 * item's answers with it.
 *
 * Streaming is treated as an enhancement: pieces of the answer are added to
 * the last assistant message of the conversation that asked.
 */
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  threadsFromLegacy,
  withChunk,
  withLastFailed,
  withMessage,
  withoutThread,
  type ChatMessage,
  type Threads,
} from "./threads";

export type { ChatMessage, ChatRole } from "./threads";

interface ChatState {
  threads: Threads;
  /** The conversation an answer is streaming into, if any. */
  streamingKey: string | null;
  addMessage: (key: string, m: Omit<ChatMessage, "id" | "createdAt"> & { id?: string }) => string;
  appendToLast: (key: string, chunk: string) => void;
  failLast: (key: string) => void;
  setStreaming: (key: string | null) => void;
  clearThread: (key: string) => void;
  /**
   * Every conversation on this phone (Profile → Clear Ask conversations),
   * except one an answer is still streaming into: its stream is still open
   * and will finish into it.
   */
  clearAll: () => void;
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      threads: {},
      streamingKey: null,

      addMessage: (key, m) => {
        const id = m.id ?? makeId();
        set((s) => ({ threads: withMessage(s.threads, key, { ...m, id, createdAt: Date.now() }) }));
        return id;
      },

      appendToLast: (key, chunk) => set((s) => ({ threads: withChunk(s.threads, key, chunk) })),

      failLast: (key) => set((s) => ({ threads: withLastFailed(s.threads, key) })),

      setStreaming: (streamingKey) => set({ streamingKey }),

      clearThread: (key) => set((s) => ({ threads: withoutThread(s.threads, key) })),

      clearAll: () =>
        set((s) => {
          const live = s.streamingKey ? s.threads[s.streamingKey] : undefined;
          return { threads: live && s.streamingKey ? { [s.streamingKey]: live } : {} };
        }),
    }),
    {
      name: "tagit-chat",
      storage: createJSONStorage(() => AsyncStorage),
      version: 1,
      // Version 0 kept one list for every item; split it by item.
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as { messages?: unknown; threads?: Threads };
        if (version < 1) return { threads: threadsFromLegacy(old.messages) };
        return { threads: old.threads ?? {} };
      },
      // The streaming flag is never saved.
      partialize: (s) => ({ threads: s.threads }),
    },
  ),
);
