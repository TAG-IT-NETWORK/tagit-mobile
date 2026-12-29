/**
 * Asking the brand to clear a report (SEC-RESET-002 section 11, flow B): a
 * tap of the item's own tag, a signature by the holder's account, then the
 * send. The server decides everything again; here is what the app must never
 * do by itself: send without a tap or a signature, claim the report is
 * cleared, or say nothing was sent when it cannot know.
 */
import type { Address } from "viem";
import type { TapOutcome } from "../../tap/outcome";
import type { SunData } from "../../types/nfc";
import { OwnerActionsApiError, fetchOwnerActions, readClearRequest, submitClearRequest, type ClearRequestView } from "../api";
import {
  clearRequestLabel,
  clearTapOf,
  performClearRequest,
  reportedNotice,
  type ClearRequestInput,
} from "../clear-request";
import { CLEAR_COPY, CLEAR_TAP_PROBLEM } from "../copy";
import { CLEAR_REASONS, clearRequestMessage } from "../message";
import { STATE } from "../rules";

const OWNER = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868" as Address;
const NOW = 1767009600000;
const SIGNATURE = "0x" + "ab".repeat(65);
const DEVICE = "d".repeat(64);
const PICC = "A".repeat(32);
const CMAC = "B".repeat(16);

const sun: SunData = { uid: "", picc: PICC, ctr: "", cmac: CMAC, tokenId: 0, rawUrl: "https://x", format: "encrypted" };
const outcome = (over: Partial<TapOutcome> = {}) =>
  ({
    kind: "tap",
    state: "reported",
    again: false,
    record: "65",
    stateCode: 5,
    product: null,
    tagId: null,
    timesChecked: null,
    price: null,
    ...over,
  }) as TapOutcome;

const view = (over: Partial<ClearRequestView> = {}): ClearRequestView => ({
  reason: "found-it",
  status: "open",
  createdAt: "2026-12-29T12:00:00.000Z",
  decidedAt: null,
  ...over,
});

describe("the tap", () => {
  it("of the reported item's own tag, checked with this phone's value, can be used", () => {
    expect(clearTapOf(outcome(), sun, DEVICE, "65", NOW)).toEqual({ ok: true, tap: { picc: PICC, cmac: CMAC, device: DEVICE, at: NOW } });
  });

  it.each([
    ["another item's tag", outcome({ record: "66" }), sun, DEVICE, "other-item"],
    ["another item's tag, whatever its state", outcome({ record: "66", state: "owned" } as Partial<TapOutcome>), sun, DEVICE, "other-item"],
    ["an item that is not reported any more", outcome({ state: "owned" } as Partial<TapOutcome>), sun, DEVICE, "not-reported"],
    ["a tag whose check failed", outcome({ state: "checkFailed", record: null } as Partial<TapOutcome>), sun, DEVICE, "not-read"],
    ["a check that did not finish", outcome({ state: "ourSide", record: null } as Partial<TapOutcome>), sun, DEVICE, "not-read"],
    ["a record nobody tapped", outcome({ kind: "record" } as Partial<TapOutcome>), sun, DEVICE, "not-read"],
    ["a phone with no value of its own", outcome(), sun, null, "not-read"],
    ["a tag that shows its id in the clear", outcome(), { ...sun, format: "plaintext" as const }, DEVICE, "not-read"],
    ["a reading without its code", outcome(), { ...sun, cmac: "" }, DEVICE, "not-read"],
  ] as const)("%s cannot", (_name, checked, read, device, why) => {
    expect(clearTapOf(checked, read, device, "65", NOW)).toEqual({ ok: false, error: CLEAR_TAP_PROBLEM[why] });
  });
});

const input = (over: Partial<ClearRequestInput> = {}): ClearRequestInput => ({
  tokenId: "65",
  reason: "found-it",
  owner: OWNER,
  account: "phone",
  tap: { picc: PICC, cmac: CMAC, device: DEVICE, at: NOW - 60_000 },
  prompt: "Ask to clear the report — item 65",
  ...over,
});
const stillWanted = () => true;
function steps(over: { sign?: jest.Mock; submit?: jest.Mock } = {}) {
  const phases: string[] = [];
  const sign = over.sign ?? jest.fn(async () => SIGNATURE);
  const submit = over.submit ?? jest.fn(async () => view());
  return { sign, submit, phases, all: { sign, submit, now: () => NOW, onPhase: (p: string) => void phases.push(p), stillWanted } };
}

describe("the request", () => {
  it("is signed by the holder's account over the text that names where it counts, then sent with the tap", async () => {
    const s = steps();
    expect(await performClearRequest(input({ account: "email" }), s.all)).toEqual({ ok: true, view: view() });
    expect(s.sign).toHaveBeenCalledWith(OWNER, clearRequestMessage("65", "found-it", NOW), "Ask to clear the report — item 65", "email", stillWanted);
    expect(s.submit).toHaveBeenCalledWith({
      tokenId: "65",
      reason: "found-it",
      owner: OWNER,
      signature: SIGNATURE,
      timestamp: NOW,
      picc: PICC,
      cmac: CMAC,
      device: DEVICE,
    });
    expect(s.phases).toEqual(["signing", "submitting"]);
  });

  it.each([
    ["the person cancelled", jest.fn(async () => Promise.reject(Object.assign(new Error("You cancelled, so nothing was changed."), { name: "UnlockCancelledError" })))],
    ["an empty signature", jest.fn(async () => "")],
    ["no signature", jest.fn(async () => undefined)],
  ])("%s: nothing is sent", async (_name, sign) => {
    const s = steps({ sign });
    expect((await performClearRequest(input(), s.all)).ok).toBe(false);
    expect(s.submit).not.toHaveBeenCalled();
    expect(s.phases).toEqual(["signing"]);
  });

  it.each([
    ["ten minutes old", NOW - 10 * 60_000],
    ["from the future (the clock was set back)", NOW + 1],
  ])("a tap that is %s: the phone is not asked to unlock, and nothing is sent", async (_name, at) => {
    const s = steps();
    expect(await performClearRequest(input({ tap: { picc: PICC, cmac: CMAC, device: DEVICE, at } }), s.all)).toEqual({
      ok: false,
      error: expect.stringMatching(/ten minutes after a tap.*Tap the item's tag again/),
      tapAgain: true,
    });
    expect(s.sign).not.toHaveBeenCalled();
    expect(s.submit).not.toHaveBeenCalled();
    expect(s.phases).toEqual([]);
  });

  const refused = async (error: unknown) => {
    const got = await performClearRequest(input(), steps({ submit: jest.fn(async () => Promise.reject(error)) }).all);
    if (got.ok) throw new Error("expected a refusal");
    return got;
  };

  it("a tap that is over sends the person back to the tag", async () => {
    for (const code of ["TAP_WINDOW_CLOSED", "TAG_NOT_THIS_ITEM", "TAP_CODE_INVALID"]) {
      const got = await refused(new OwnerActionsApiError(code, 409));
      expect(got.tapAgain).toBe(true);
      expect(got.error).toMatch(/ten minutes after a tap.*Tap the item's tag again/);
    }
  });

  it("the server's other answers, in plain words and never its codes", async () => {
    const said = async (code: string, status: number) => (await refused(new OwnerActionsApiError(code, status))).error;
    expect(await said("CLEAR_REQUEST_OPEN", 409)).toMatch(/already has your request/);
    expect(await said("ITEM_NOT_REPORTED", 409)).toMatch(/isn't reported any more/);
    expect(await said("NOT_OWNER", 403)).toMatch(/Only the account that holds this item/);
    expect(await said("RATE_LIMITED", 429)).toMatch(/wait a while/);
    expect(await said("VALIDATION_ERROR", 400)).toMatch(/date and time/);
    for (const [code, status] of [["CLEAR_REQUEST_OPEN", 409], ["VALIDATION_ERROR", 400], ["INTERNAL_ERROR", 500], ["SOMETHING_NEW", 418]] as const) {
      expect(await said(code, status)).not.toMatch(/[A-Z]+_[A-Z]+|wallet|chain|token/);
    }
  });

  it("no answer is never called 'nothing was sent': it may have arrived", async () => {
    for (const error of [new TypeError("Network request failed"), new OwnerActionsApiError("INTERNAL_ERROR", 500), new OwnerActionsApiError("not understood", 502)]) {
      const got = await refused(error);
      expect(got.error).toMatch(/Check the item's page/);
      expect(got.error).not.toMatch(/nothing (was|has been)/i);
      expect(got.tapAgain).toBe(true);
    }
  });
});

describe("what goes over the wire", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });
  const answers = (body: unknown, status = 200) => {
    const mock = jest.fn(async (_url: string, _init?: { method?: string; body?: string }) => ({ ok: status < 400, status, json: async () => body }));
    global.fetch = mock as unknown as typeof fetch;
    return mock;
  };
  const request = { tokenId: "65", reason: "found-it" as const, owner: OWNER, signature: SIGNATURE, timestamp: NOW, picc: PICC, cmac: CMAC, device: DEVICE };

  it("the nine fields the server takes, and no others", async () => {
    const mock = answers({ ok: true, clearRequest: view() }, 201);
    expect(await submitClearRequest(request)).toEqual(view());
    const [url, init] = mock.mock.calls[0];
    expect(url).toBe("https://api.tagit.network/api/v1/assets/65/owner-actions");
    expect(JSON.parse(init!.body!)).toEqual({
      action: "request-clear",
      params: { reason: "found-it" },
      owner: OWNER,
      signature: SIGNATURE,
      timestamp: NOW,
      source: "app",
      picc: PICC,
      cmac: CMAC,
      device: DEVICE,
    });
  });

  it("an answer that is not understood is not called sent, and a refusal keeps its code for the app's own words", async () => {
    answers({ ok: true }, 201);
    await expect(submitClearRequest(request)).rejects.toMatchObject({ name: "OwnerActionsApiError", statusCode: 502 });
    answers({ error: "TAP_WINDOW_CLOSED", message: "Tap the tag again" }, 409);
    await expect(submitClearRequest(request)).rejects.toMatchObject({ message: "TAP_WINDOW_CLOSED", statusCode: 409 });
  });

  it("the item's feed says how the request stands; an older server says nothing, and that is 'not known'", async () => {
    answers({ ok: true, actions: [], clearRequest: view({ status: "declined" }) });
    expect((await fetchOwnerActions("65", OWNER)).clearRequest).toEqual(view({ status: "declined" }));
    answers({ ok: true, actions: [], clearRequest: null });
    expect((await fetchOwnerActions("65", OWNER)).clearRequest).toBeNull();
    answers({ ok: true, actions: [] });
    expect(await fetchOwnerActions("65", OWNER)).toEqual({ actions: [], clearRequest: undefined });
    // An item kept private: the public answer is empty, and its owner can still ask.
    answers({ ok: true, tokenId: "65", restricted: true, actions: [] });
    expect(await fetchOwnerActions("65", OWNER)).toEqual({ actions: [], clearRequest: null });
    for (const odd of ["open", 5, {}, view({ status: "maybe" as never }), view({ reason: "because" as never })]) {
      expect(readClearRequest(odd)).toBeUndefined();
    }
  });
});

describe("on a reported item's page", () => {
  it("offers to ask when nothing is waiting, and never on a guess", () => {
    expect(reportedNotice(STATE.FLAGGED, true, null)?.canAsk).toBe(true);
    expect(reportedNotice(STATE.FLAGGED, true, undefined)?.canAsk).toBe(false);
    expect(reportedNotice(STATE.FLAGGED, true, view())).toMatchObject({ canAsk: false, text: expect.stringMatching(/haven't answered yet/) });
    expect(reportedNotice(STATE.FLAGGED, true, view({ status: "declined", decidedAt: "2026-12-29T13:00:00.000Z" }))).toMatchObject({
      canAsk: true,
      text: expect.stringMatching(/declined your request.*stays reported/),
    });
    // Cleared once, and reported again since.
    expect(reportedNotice(STATE.FLAGGED, true, view({ status: "cleared" }))?.canAsk).toBe(true);
    expect(reportedNotice(STATE.FLAGGED, true, view({ status: "closed" }))?.canAsk).toBe(true);
  });

  it("is for the holder of a reported item only", () => {
    expect(reportedNotice(STATE.FLAGGED, false, null)).toBeNull();
    for (const state of [0, 1, STATE.BOUND, STATE.ACTIVATED, STATE.CLAIMED, STATE.RECYCLED]) {
      expect(reportedNotice(state, true, null)).toBeNull();
    }
  });

  it("names how it ended, and an item that is no longer reported is not called waiting", () => {
    expect(clearRequestLabel(view(), STATE.FLAGGED)).toBe("Waiting");
    expect(clearRequestLabel(view({ status: "cleared" }), STATE.CLAIMED)).toBe("Cleared");
    expect(clearRequestLabel(view({ status: "declined" }), STATE.FLAGGED)).toBe("Declined");
    expect(clearRequestLabel(view({ status: "closed" }), STATE.CLAIMED)).toBe("Closed");
    expect(clearRequestLabel(view(), STATE.CLAIMED)).toBe("Cleared");
    expect(clearRequestLabel(view(), STATE.RECYCLED)).toBe("Closed");
    // State not read yet: never "Cleared".
    expect(clearRequestLabel(view(), 0)).toBe("Waiting");
  });
});

describe("the words", () => {
  it("the three reasons of the approved design, and no others", () => {
    expect(CLEAR_COPY.reasons.map((r) => r.label)).toEqual(["Found it", "Got it back", "Reported by mistake"]);
    expect(CLEAR_COPY.reasons.map((r) => r.value)).toEqual([...CLEAR_REASONS]);
    expect(CLEAR_COPY.offer).toBe("Found it? Ask the brand to clear the report");
  });

  it("promise nothing the brand has not decided, and use no words of the trade", () => {
    const all = JSON.stringify([CLEAR_COPY, CLEAR_TAP_PROBLEM]);
    expect(all).not.toMatch(/\b(chain|token|wallet|NFC|chip|protocol|registry)\b/i);
    expect(CLEAR_COPY.blurb).toMatch(/Nothing changes until they answer/);
  });
});
