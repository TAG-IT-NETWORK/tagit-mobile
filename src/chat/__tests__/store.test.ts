/**
 * Chat store: Profile → Clear Ask conversations never cuts off an answer
 * that is still streaming in.
 */
// In-memory AsyncStorage — the factory must be self-contained (jest.mock hoist).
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


import { useChatStore } from "../store";

describe("clearAll", () => {
  beforeEach(() => useChatStore.setState({ threads: {}, streamingKey: null }));

  it("clears every conversation when nothing is streaming", () => {
    const s = useChatStore.getState();
    s.addMessage("item:1", { role: "user", content: "Q" });
    s.addMessage("general", { role: "user", content: "Q" });
    useChatStore.getState().clearAll();
    expect(useChatStore.getState().threads).toEqual({});
  });

  it("keeps the one an answer is streaming into", () => {
    const s = useChatStore.getState();
    s.addMessage("item:1", { role: "user", content: "Q1" });
    s.addMessage("item:2", { role: "user", content: "Q2" });
    s.addMessage("item:2", { role: "assistant", content: "" });
    s.setStreaming("item:2");
    useChatStore.getState().clearAll();
    expect(Object.keys(useChatStore.getState().threads)).toEqual(["item:2"]);
    expect(useChatStore.getState().streamingKey).toBe("item:2");
  });
});
