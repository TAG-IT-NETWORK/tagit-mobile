import { askForBrandPage, fetchBrandPages, type AfterSaleDeps, type RawTap } from "../api";

const TAP: RawTap = { record: "65", picc: "83FC71C1CD9F31A80D8B6FB26CB571CC", cmac: "72DAD10B23CD1E31", device: "a".repeat(64) };
const GO = { url: "https://help.brand.example/returns?tagit_ref=00", domains: ["brand.example"] };

function deps(answer: { status: number; body?: unknown } | "down" | "never" | "not-json") {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const d: AfterSaleDeps = {
    apiUrl: "https://api.test",
    appHeaders: { Authorization: "Bearer app-key" },
    timeoutMs: 20,
    fetch: ((url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (answer === "down") return Promise.reject(new TypeError("Network request failed"));
      if (answer === "never") {
        return new Promise((_r, reject) => init.signal?.addEventListener("abort", () => reject(new Error("Aborted"))));
      }
      if (answer === "not-json") {
        return Promise.resolve({ status: 200, json: () => Promise.reject(new SyntaxError("x")) });
      }
      return Promise.resolve({ status: answer.status, json: () => Promise.resolve(answer.body) });
    }) as unknown as typeof fetch,
  };
  return { d, calls };
}
const bodyOf = (init: RequestInit) => JSON.parse(String(init.body)) as Record<string, unknown>;

describe("what the brand offers", () => {
  it("sends the raw tap, the item and the phone, in the body and nowhere else", async () => {
    const { d, calls } = deps({ status: 200, body: { actions: ["repair", "return"], shop: true } });
    expect(await fetchBrandPages(TAP, d)).toEqual(["return", "repair", "shop"]);
    expect(calls[0]!.url).toBe("https://api.test/api/v1/app/after-sale/offered");
    expect(bodyOf(calls[0]!.init)).toEqual({ picc: TAP.picc, cmac: TAP.cmac, tokenId: "65", device: TAP.device });
  });

  it("shows only pages it knows, whatever the server names", async () => {
    const { d } = deps({ status: 200, body: { actions: ["return", "refund", 7, null], shop: "yes" } });
    expect(await fetchBrandPages(TAP, d)).toEqual(["return"]);
  });

  it.each<[string, Parameters<typeof deps>[0]]>([
    ["a refusal", { status: 409, body: { error: "TAP_WINDOW_CLOSED" } }],
    ["a server that does not have the route yet", { status: 404, body: {} }],
    ["no network", "down"],
    ["no answer in time", "never"],
    ["an answer that is not one", "not-json"],
    ["a list that is not one", { status: 200, body: { actions: "return" } }],
  ])("offers nothing after %s", async (_what, answer) => {
    expect(await fetchBrandPages(TAP, deps(answer).d)).toEqual([]);
  });
});

describe("opening a page", () => {
  it("asks for the one that was pressed, and hands back the address when it is on the brand's list", async () => {
    const { d, calls } = deps({ status: 200, body: GO });
    expect(await askForBrandPage(TAP, "return", d)).toEqual({ kind: "go", url: GO.url });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://api.test/api/v1/app/after-sale/open");
    expect(bodyOf(calls[0]!.init)).toEqual({
      picc: TAP.picc, cmac: TAP.cmac, tokenId: "65", device: TAP.device, action: "return",
    });
  });

  it.each<[string, unknown]>([
    ["off the brand's list", { ...GO, url: "https://evil.example/returns" }],
    ["not https", { ...GO, url: "http://help.brand.example/returns" }],
    ["with no list beside it", { url: GO.url }],
    ["missing", { domains: GO.domains }],
  ])("opens nothing when the address is %s", async (_what, body) => {
    expect(await askForBrandPage(TAP, "return", deps({ status: 200, body }).d)).toEqual({ kind: "later" });
  });

  it.each<[string, Parameters<typeof deps>[0], string]>([
    ["the ten minutes are over", { status: 409, body: { error: "TAP_WINDOW_CLOSED" } }, "tap-again"],
    ["the tag moved to another item", { status: 400, body: { error: "TAG_NOT_THIS_ITEM" } }, "tap-again"],
    ["the brand has no such page", { status: 404, body: { error: "AFTER_SALE_NOT_OFFERED" } }, "not-offered"],
    ["the item was reported or retired since", { status: 409, body: { error: "ITEM_NOT_VERIFIED" } }, "not-offered"],
    ["too many tries", { status: 429, body: { error: "RATE_LIMITED" } }, "too-many"],
    ["the server is down", { status: 503, body: {} }, "later"],
    ["the route is missing", { status: 404, body: {} }, "later"],
    ["the key is refused", { status: 401, body: {} }, "later"],
    ["no network", "down", "later"],
    ["no answer in time", "never", "later"],
    // An address beside a refusal is not an address.
    ["a refusal with an address in it", { status: 409, body: { ...GO, error: "TAP_WINDOW_CLOSED" } }, "tap-again"],
  ])("when %s it says so, and opens nothing", async (_what, answer, kind) => {
    expect(await askForBrandPage(TAP, "return", deps(answer).d)).toEqual({ kind });
  });
});
