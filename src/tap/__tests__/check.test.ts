import { CHECK_TIMEOUT_MS, checkTag, checkoutUrl, loadListing, lookUpRecord, type CheckDeps } from "../check";
import type { SunData } from "../../types/nfc";

const REAL: SunData = { uid: "", picc: "83FC71C1CD9F31A80D8B6FB26CB571CC", ctr: "", cmac: "72DAD10B23CD1E31", tokenId: 0, rawUrl: "https://verify.tagit.network/sun?picc=x&cmac=y", format: "encrypted" };
const CLEAR: SunData = { uid: "049F5032A16C80", picc: "", ctr: "000005", cmac: "2446E5A3B7F81D90", tokenId: 1, rawUrl: "x", format: "plaintext" };

const PASSED = {
  verified: true, bound: true, uid: "04727B8AFF1890", tapCounter: 10, tapLink: "fresh",
  asset: { tokenId: "63", stateCode: 3, name: "Day Cream" },
};
const USED = { verified: false, bound: true, uid: "04727B8AFF1890", tapCounter: 10, reason: "x", tapLink: "used" };
const BUSY = { verified: false, error: "We couldn't finish the check." };

type Step = { status: number; body: unknown } | "never" | "down" | "not-json";

/** A fetch that plays a script, one step per call, and honours the abort signal. */
function scripted(steps: Step[]) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchMock = jest.fn((url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const step = steps[calls.length - 1] ?? "down";
    if (step === "down") return Promise.reject(new TypeError("Network request failed"));
    if (step === "never") {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(new Error("Aborted")));
      });
    }
    if (step === "not-json") {
      return Promise.resolve({ status: 200, json: () => Promise.reject(new SyntaxError("Unexpected token <")) });
    }
    return Promise.resolve({ status: step.status, json: () => Promise.resolve(step.body) });
  });
  return { calls, fetchMock };
}

function deps(steps: Step[], over: Partial<CheckDeps> = {}) {
  const { calls, fetchMock } = scripted(steps);
  const onRetry = jest.fn();
  const d: CheckDeps = {
    fetch: fetchMock as unknown as typeof fetch,
    verifierUrl: "https://verify.test",
    apiUrl: "https://api.test",
    appHeaders: { Authorization: "Bearer app-key" },
    onRetry,
    ...over,
  };
  return { d, calls, onRetry };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe("checking a tag", () => {
  it("asks the shopper server once, with the tag's two values and nothing else", async () => {
    const { d, calls, onRetry } = deps([{ status: 200, body: PASSED }]);
    const outcome = await checkTag(REAL, d);
    expect(outcome).toMatchObject({ kind: "tap", state: "newNotForSale", record: "63" });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://verify.test/api/verify?picc=83FC71C1CD9F31A80D8B6FB26CB571CC&cmac=72DAD10B23CD1E31");
    expect(calls[0]!.init.headers).toEqual({ Accept: "application/json" });
    expect(calls[0]!.init.method).toBeUndefined();
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("says which phone it is, in a header, when the phone has a value; on the second try too", async () => {
    const device = "a".repeat(64);
    const { d, calls } = deps([{ status: 503, body: BUSY }, { status: 200, body: PASSED }], { device });
    await checkTag(REAL, d);
    expect(calls).toHaveLength(2);
    for (const call of calls) {
      expect(call.init.headers).toEqual({ Accept: "application/json", "x-tagit-app-device": device });
      expect(call.url).not.toContain(device);
    }
  });

  it("checks the tag all the same when the phone has no value", async () => {
    const { d, calls } = deps([{ status: 200, body: PASSED }], { device: null });
    expect(await checkTag(REAL, d)).toMatchObject({ state: "newNotForSale" });
    expect(calls[0]!.init.headers).toEqual({ Accept: "application/json" });
  });

  it("tells the phone's value to nobody but the shopper server", async () => {
    const { d, calls } = deps([{ status: 200, body: PASSED }, { status: 200, body: {} }, { status: 200, body: {} }], { device: "a".repeat(64) });
    await checkTag(CLEAR, d);
    await lookUpRecord("63", d);
    await loadListing("63", d);
    expect(JSON.stringify(calls)).not.toContain("a".repeat(64));
  });

  it("the time limit is 8 seconds", () => {
    expect(CHECK_TIMEOUT_MS).toBe(8000);
  });

  it("gives a try 8 seconds, then tries ONCE more, then says it could not finish", async () => {
    const { d, calls, onRetry } = deps(["never", "never", { status: 200, body: PASSED }]);
    const pending = checkTag(REAL, d);
    let settled = false;
    void pending.then(() => (settled = true));

    await jest.advanceTimersByTimeAsync(7_999);
    expect(calls).toHaveLength(1);
    expect(onRetry).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(calls).toHaveLength(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(8_000);

    expect(await pending).toMatchObject({ kind: "tap", state: "ourSide" });
    expect(calls).toHaveLength(2); // never a third
  });

  it("a second try that answers is the result", async () => {
    const { d, calls } = deps(["never", { status: 200, body: PASSED }]);
    const pending = checkTag(REAL, d);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(await pending).toMatchObject({ state: "newNotForSale" });
    expect(calls).toHaveLength(2);
  });

  it.each([
    ["the network failed", "down" as Step],
    ["the server could not finish", { status: 503, body: BUSY } as Step],
    ["the answer was not an answer", "not-json" as Step],
  ])("retries once when %s", async (_name, first) => {
    const { d, calls, onRetry } = deps([first, { status: 200, body: PASSED }]);
    expect(await checkTag(REAL, d)).toMatchObject({ state: "newNotForSale" });
    expect(calls).toHaveLength(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a passed check", { status: 200, body: PASSED }, "newNotForSale"],
    ["a failed check", { status: 200, body: { verified: false, reason: "x" } }, "checkFailed"],
    ["a used link", { status: 200, body: USED }, "linkUsed"],
    ["an incomplete link", { status: 400, body: { verified: false, error: "x" } }, "linkIncomplete"],
    ["a reported item", { status: 200, body: { ...PASSED, verified: false, asset: { ...PASSED.asset, stateCode: 5 } } }, "reported"],
  ])("does NOT retry after %s", async (_name, first, state) => {
    const { d, calls, onRetry } = deps([first as Step, { status: 200, body: PASSED }]);
    expect(await checkTag(REAL, d)).toMatchObject({ state });
    expect(calls).toHaveLength(1);
    expect(onRetry).not.toHaveBeenCalled();
  });

  it("'already used' on the retry is our side: the first try may have opened the link", async () => {
    const { d } = deps(["never", { status: 200, body: USED }]);
    const pending = checkTag(REAL, d);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(await pending).toMatchObject({ kind: "tap", state: "ourSide" });
  });

  it("but a used link on the FIRST try is a used link", async () => {
    const { d } = deps([{ status: 200, body: USED }]);
    expect(await checkTag(REAL, d)).toMatchObject({ state: "linkUsed" });
  });

  it("two failures in a row end as 'we couldn't finish', and never throw", async () => {
    for (const steps of [["down", "down"], [{ status: 503, body: BUSY }, { status: 502, body: BUSY }], ["not-json", "down"]] as Step[][]) {
      const { d, calls } = deps(steps);
      expect(await checkTag(REAL, d)).toMatchObject({ kind: "tap", state: "ourSide" });
      expect(calls).toHaveLength(2);
    }
  });

  it("a fetch that throws at once is still only 'we couldn't finish'", async () => {
    const d = deps([]).d;
    d.fetch = (() => {
      throw new Error("boom");
    }) as unknown as typeof fetch;
    await expect(checkTag(REAL, d)).resolves.toMatchObject({ state: "ourSide" });
  });

  it("a tag read without its values asks nobody", async () => {
    for (const sun of [{ ...REAL, picc: "" }, { ...REAL, cmac: "" }, { ...CLEAR, uid: "" }]) {
      const { d, calls } = deps([{ status: 200, body: PASSED }]);
      expect(await checkTag(sun, d)).toMatchObject({ state: "linkIncomplete" });
      expect(calls).toHaveLength(0);
    }
  });

  it("clears its timer when the answer comes in time", async () => {
    const { d } = deps([{ status: 200, body: PASSED }]);
    await checkTag(REAL, d);
    expect(jest.getTimerCount()).toBe(0);
  });
});

describe("a tag that shows its id in the clear", () => {
  it("goes to the app's own check with the app key, and an unsigned answer is only a record", async () => {
    const body = { verified: true, asset: { tokenId: "1", stateCode: 4, name: "Demo" }, proof: { scheme: null, signature: "0x", counter: 5 } };
    const { d, calls } = deps([{ status: 200, body }]);
    const outcome = await checkTag(CLEAR, d);
    expect(outcome).toMatchObject({ kind: "record", state: "registered", record: "1" });
    expect(calls[0]!.url).toBe("https://api.test/api/v1/verify");
    expect(calls[0]!.init.method).toBe("POST");
    expect(calls[0]!.init.headers).toMatchObject({ Authorization: "Bearer app-key", "Content-Type": "application/json" });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      tokenId: 1,
      nfcPayload: { uid: "0x049F5032A16C80", cmac: "0x2446E5A3B7F81D90", counter: 5 },
    });
  });

  it("a made-up code is a failed check, with no item and no crash", async () => {
    const { d, calls } = deps([{ status: 400, body: { error: "CMAC_INVALID", message: "wrong code" } }]);
    const outcome = await checkTag(CLEAR, d);
    expect(outcome).toMatchObject({ kind: "tap", state: "checkFailed", record: null, product: null });
    expect(calls).toHaveLength(1);
  });

  it("the app key is never sent to the shopper server", async () => {
    const { d, calls } = deps([{ status: 200, body: PASSED }]);
    await checkTag(REAL, d);
    expect(JSON.stringify(calls[0]!.init)).not.toContain("app-key");
  });
});

describe("the record and the listing", () => {
  const RECORD = { tokenId: "64", stateCode: 3, name: "Glasses", price: { display: "$299.00", saleState: "listed" } };

  it("the demo reads the item's public record, with no tag values and no key", async () => {
    const { d, calls } = deps([{ status: 200, body: RECORD }]);
    expect(await lookUpRecord("64", d)).toMatchObject({ kind: "record", state: "registered", price: "$299.00" });
    expect(calls[0]!.url).toBe("https://api.test/api/v1/assets/64?chainId=84532");
    expect(JSON.stringify(calls[0]!.init)).not.toContain("app-key");
  });

  it("retries once, then says the record could not be loaded", async () => {
    const one = deps(["down", { status: 200, body: RECORD }]);
    expect(await lookUpRecord("64", one.d)).toMatchObject({ state: "registered" });
    expect(one.calls).toHaveLength(2);
    const two = deps([{ status: 500, body: null }, "down"]);
    expect(await lookUpRecord("64", two.d)).toMatchObject({ kind: "record", state: "notLoaded" });
    expect(two.calls).toHaveLength(2);
  });

  it("a number that is not a record number asks nobody", async () => {
    for (const bad of ["0", "-1", "1e3", "../63", "63?x=1", ""]) {
      const { d, calls } = deps([{ status: 200, body: RECORD }]);
      expect(await lookUpRecord(bad, d)).toMatchObject({ kind: "record", state: "noRecord" });
      expect(await loadListing(bad, d)).toEqual({ kind: "unknown" });
      expect(calls).toHaveLength(0);
    }
  });

  it("the listing is asked once and is 'unknown' on any failure", async () => {
    expect(await loadListing("64", deps([{ status: 200, body: RECORD }]).d)).toEqual({ kind: "listed", price: "$299.00" });
    for (const step of ["down", "not-json", { status: 404, body: {} }, { status: 500, body: RECORD }] as Step[]) {
      const { d, calls } = deps([step, { status: 200, body: RECORD }]);
      expect(await loadListing("64", d)).toEqual({ kind: "unknown" });
      expect(calls).toHaveLength(1);
    }
  });

  it("Buy now opens the item's page on the shopper site, and nothing else", () => {
    expect(checkoutUrl("https://verify.tagit.network", "64")).toBe("https://verify.tagit.network/asset/64");
    for (const [base, record] of [
      ["https://verify.tagit.network", "64/../../x"],
      ["https://verify.tagit.network", "javascript:1"],
      ["http://verify.tagit.network", "64"],
      ["https://verify.tagit.network/evil?x=", "64"],
      ["javascript:alert(1)//", "64"],
      ["", "64"],
    ]) {
      expect(checkoutUrl(base!, record!)).toBeNull();
    }
  });
});
