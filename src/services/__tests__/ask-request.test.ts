import { ASK_TURNS_SENT, askAuthHeaders, askErrorMessage, buildAskBody, recentTurns } from "../ask-request";

describe("buildAskBody", () => {
  it("sends history + tokenId only (server-side grounding, META-T28)", () => {
    const body = JSON.parse(buildAskBody([{ role: "user", content: "What is this?" }], "43"));
    expect(body).toEqual({ messages: [{ role: "user", content: "What is this?" }], tokenId: "43" });
    expect(body).not.toHaveProperty("assetContext");
  });
  it("omits tokenId when absent or not a decimal id, and drops empty turns", () => {
    expect(JSON.parse(buildAskBody([{ role: "user", content: "hi" }, { role: "assistant", content: "" }]))).toEqual({
      messages: [{ role: "user", content: "hi" }],
    });
    expect(JSON.parse(buildAskBody([{ role: "user", content: "hi" }], "0x12"))).toEqual({ messages: [{ role: "user", content: "hi" }] });
  });
});

describe("askAuthHeaders", () => {
  it("prefers the app-tier Ask key, falls back to the general key, else nothing", () => {
    expect(askAuthHeaders("ask-key", "api-key")).toEqual({ Authorization: "Bearer ask-key" });
    expect(askAuthHeaders("", "api-key")).toEqual({ Authorization: "Bearer api-key" });
    expect(askAuthHeaders("", "")).toEqual({});
  });
});

describe("askErrorMessage", () => {
  it("uses the server's message when present", () => {
    expect(askErrorMessage(503, "Ask is not configured")).toBe("Ask is not configured");
  });
  it("maps statuses to human copy and defaults to a network error", () => {
    expect(askErrorMessage(401)).toMatch(/update the app/);
    expect(askErrorMessage(429)).toMatch(/Too many/);
    expect(askErrorMessage(503)).toMatch(/temporarily unavailable/);
    expect(askErrorMessage(0)).toMatch(/Connection error/);
    expect(askErrorMessage(undefined)).toMatch(/Connection error/);
  });
});

describe("recentTurns", () => {
  const turns = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ role: (i % 2 === 0 ? "user" : "assistant") as "user" | "assistant", content: `t${i}` }));

  it("sends a short conversation whole", () => {
    expect(recentTurns(turns(3))).toEqual(turns(3));
  });

  it("cuts a long one to the newest turns, under the server's limit of 40", () => {
    const sent = recentTurns(turns(101));
    expect(sent.length).toBeLessThanOrEqual(ASK_TURNS_SENT);
    expect(ASK_TURNS_SENT).toBeLessThanOrEqual(40);
    expect(sent[sent.length - 1]!.content).toBe("t100");
  });

  it("always starts at a question, and leaves empty turns out", () => {
    const sent = recentTurns([
      { role: "assistant", content: "hello" },
      { role: "user", content: "Q" },
      { role: "assistant", content: "" },
      { role: "user", content: "Q2" },
    ]);
    expect(sent).toEqual([
      { role: "user", content: "Q" },
      { role: "user", content: "Q2" },
    ]);
    expect(recentTurns([{ role: "assistant", content: "only an answer" }])).toEqual([]);
  });
});
