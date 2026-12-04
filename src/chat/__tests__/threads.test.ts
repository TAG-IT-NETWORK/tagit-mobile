import {
  GENERAL_THREAD,
  MAX_KEPT_PER_THREAD,
  recordOfThread,
  threadKey,
  threadsFromLegacy,
  upstreamTurns,
  withChunk,
  withLastFailed,
  withMessage,
  withoutThread,
  type ChatMessage,
} from "../threads";

const msg = (id: string, role: "user" | "assistant", content: string, assetTokenId?: string): ChatMessage => ({
  id,
  role,
  content,
  createdAt: 1,
  ...(assetTokenId ? { assetTokenId } : {}),
});

describe("one conversation per item", () => {
  it("keys an item by its record number, anything else is the general conversation", () => {
    expect(threadKey("63")).toBe("item:63");
    expect(threadKey(undefined)).toBe(GENERAL_THREAD);
    expect(threadKey("")).toBe(GENERAL_THREAD);
    expect(threadKey("0x12")).toBe(GENERAL_THREAD);
    expect(recordOfThread("item:63")).toBe("63");
    expect(recordOfThread(GENERAL_THREAD)).toBeNull();
  });

  it("a question about one item never lands in another item's conversation", () => {
    let t = withMessage({}, threadKey("63"), msg("a", "user", "What is it?", "63"));
    t = withMessage(t, threadKey("64"), msg("b", "user", "And this one?", "64"));
    expect(t["item:63"]!.map((m) => m.id)).toEqual(["a"]);
    expect(t["item:64"]!.map((m) => m.id)).toEqual(["b"]);
  });

  it("adds streamed pieces to the last answer of that conversation only", () => {
    let t = withMessage({}, "item:63", msg("a", "user", "Q"));
    t = withMessage(t, "item:63", msg("b", "assistant", ""));
    t = withMessage(t, "item:64", msg("c", "assistant", "other"));
    t = withChunk(t, "item:63", "Hel");
    t = withChunk(t, "item:63", "lo");
    expect(t["item:63"]![1]!.content).toBe("Hello");
    expect(t["item:64"]![0]!.content).toBe("other");
  });

  it("never adds a piece to a question, or to a conversation that does not exist", () => {
    const t = withMessage({}, "item:63", msg("a", "user", "Q"));
    expect(withChunk(t, "item:63", "x")).toBe(t);
    expect(withChunk(t, "item:99", "x")).toBe(t);
  });

  it("keeps only the newest messages of a conversation on the phone", () => {
    let t = {};
    for (let i = 0; i < MAX_KEPT_PER_THREAD + 5; i++) t = withMessage(t, "general", msg(String(i), "user", "q"));
    const list = (t as Record<string, ChatMessage[]>).general!;
    expect(list).toHaveLength(MAX_KEPT_PER_THREAD);
    expect(list[0]!.id).toBe("5");
  });

  it("a new chat clears that conversation and leaves the others", () => {
    const t = withMessage(withMessage({}, "item:63", msg("a", "user", "Q")), "general", msg("b", "user", "Q"));
    expect(Object.keys(withoutThread(t, "item:63"))).toEqual(["general"]);
    expect(withoutThread(t, "item:99")).toBe(t);
  });
});

describe("conversations saved by an earlier build", () => {
  it("are split by the item each message was asked about", () => {
    const old = [
      msg("1", "user", "about 63", "63"),
      msg("2", "assistant", "answer 63", "63"),
      msg("3", "user", "general"),
      msg("4", "user", "about 64", "64"),
    ];
    const t = threadsFromLegacy(old);
    expect(t["item:63"]!.map((m) => m.id)).toEqual(["1", "2"]);
    expect(t.general!.map((m) => m.id)).toEqual(["3"]);
    expect(t["item:64"]!.map((m) => m.id)).toEqual(["4"]);
  });

  it("drops anything that is not a well-formed message, and survives garbage", () => {
    expect(threadsFromLegacy(undefined)).toEqual({});
    expect(threadsFromLegacy("nope")).toEqual({});
    const t = threadsFromLegacy([null, { id: 1 }, { id: "x", role: "system", content: "", createdAt: 1 }, msg("ok", "user", "fine")]);
    expect(t).toEqual({ general: [msg("ok", "user", "fine")] });
  });
});

describe("an answer that did not arrive", () => {
  it("is marked, and never sent upstream with its question", () => {
    let t = withMessage({}, "item:63", msg("1", "user", "Q1"));
    t = withMessage(t, "item:63", msg("2", "assistant", "A1"));
    t = withMessage(t, "item:63", msg("3", "user", "Q2"));
    t = withMessage(t, "item:63", msg("4", "assistant", "Too many questions right now"));
    t = withLastFailed(t, "item:63");
    t = withMessage(t, "item:63", msg("5", "user", "Q3"));
    expect(t["item:63"]![3]!.failed).toBe(true);
    expect(upstreamTurns(t["item:63"]!)).toEqual([
      { role: "user", content: "Q1" },
      { role: "assistant", content: "A1" },
      { role: "user", content: "Q3" },
    ]);
  });

  it("only an answer can be marked", () => {
    const t = withMessage({}, "general", msg("1", "user", "Q"));
    expect(withLastFailed(t, "general")).toBe(t);
  });
});

describe("an answer stopped before any text", () => {
  it("is left out with its question, so two questions never go up in a row", () => {
    let t = withMessage({}, "item:7", msg("1", "user", "Q1"));
    t = withMessage(t, "item:7", msg("2", "assistant", ""));
    t = withMessage(t, "item:7", msg("3", "user", "Q2"));
    expect(upstreamTurns(t["item:7"]!)).toEqual([{ role: "user", content: "Q2" }]);
  });

  it("a part answer that was stopped still goes up", () => {
    let t = withMessage({}, "item:7", msg("1", "user", "Q1"));
    t = withMessage(t, "item:7", msg("2", "assistant", "It was made"));
    t = withMessage(t, "item:7", msg("3", "user", "Q2"));
    expect(upstreamTurns(t["item:7"]!)).toHaveLength(3);
  });
});

describe("an error saved by an earlier build", () => {
  it("is marked as failed when the old list is split", () => {
    const t = threadsFromLegacy([
      msg("1", "user", "Q", "9"),
      msg("2", "assistant", "⚠️ Too many questions right now", "9"),
    ]);
    expect(t["item:9"]![1]!.failed).toBe(true);
    expect(upstreamTurns(t["item:9"]!)).toEqual([]);
  });
});
