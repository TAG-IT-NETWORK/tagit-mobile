/**
 * One owner action from start to end (src/owner-actions/run.ts): nothing is
 * sent without a signature, a cancel ends the action, the same message and
 * request are used for both accounts, and retire keeps its wait
 * (SEC-RESET-002 section 13, flow B).
 */
import type { Address } from "viem";
import { submitOwnerAction, type OwnerActionView, type SubmitOwnerActionRequest } from "../api";
import { ACTION_COPY } from "../copy";
import { OWNER_ACTIONS, RECYCLE_GRACE_HOURS, isOwnerActionMessage, ownerActionMessage, ownerActionTokenId } from "../message";
import { STATE, availableActions } from "../rules";
import { GENERIC_ERROR, friendlyError, performOwnerAction, type OwnerActionInput } from "../run";

const EMAIL = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868" as Address;
const PHONE = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113" as Address;
const NOW = 1757500000000;
const SIGNATURE = "0x" + "ab".repeat(65);

const view = (over: Partial<OwnerActionView> = {}): OwnerActionView => ({
  id: 1,
  tokenId: "62",
  action: "flag",
  status: "executed",
  params: {},
  executeAt: null,
  executedAt: null,
  txHash: null,
  error: null,
  createdAt: "2026-12-26T00:00:00.000Z",
  ...over,
});

const input = (over: Partial<OwnerActionInput> = {}): OwnerActionInput => ({
  tokenId: "62",
  action: "flag",
  params: { reason: "lost" },
  owner: EMAIL,
  account: "email",
  prompt: "Report lost or stolen — item 62",
  ...over,
});

function steps(over: { sign?: jest.Mock; submit?: jest.Mock } = {}) {
  const phases: string[] = [];
  const sign = over.sign ?? jest.fn(async () => SIGNATURE);
  const submit = over.submit ?? jest.fn(async (_request: SubmitOwnerActionRequest) => view());
  return { sign, submit, phases, all: { sign, submit, now: () => NOW, onPhase: (p: string) => void phases.push(p) } };
}

/** An error as the signing door throws it: a named class with words for the person. */
function named(name: string, message: string): Error {
  const error = new Error(message);
  error.name = name;
  return error;
}

describe("an owner action", () => {
  it("is signed by the account that holds the item, then sent with that signature", async () => {
    const s = steps();
    const outcome = await performOwnerAction(input(), s.all);

    const message = ownerActionMessage("62", "flag", { reason: "lost" }, NOW);
    expect(s.sign).toHaveBeenCalledTimes(1);
    expect(s.sign).toHaveBeenCalledWith(EMAIL, message, "Report lost or stolen — item 62", "email");
    expect(s.submit).toHaveBeenCalledTimes(1);
    expect(s.submit).toHaveBeenCalledWith({
      tokenId: "62",
      action: "flag",
      params: { reason: "lost" },
      owner: EMAIL,
      signature: SIGNATURE,
      timestamp: NOW,
    });
    expect(s.phases).toEqual(["signing", "submitting"]);
    expect(outcome).toEqual({ ok: true, view: view() });
  });

  it("sends what the server needs to rebuild the signed text: same item, action, params and time", async () => {
    const s = steps();
    await performOwnerAction(input({ action: "list", params: { priceUsdc: "25" } }), s.all);
    const signed = s.sign.mock.calls[0][1] as string;
    const sent = s.submit.mock.calls[0][0] as SubmitOwnerActionRequest;
    expect(isOwnerActionMessage(signed)).toBe(true);
    expect(ownerActionMessage(sent.tokenId, sent.action, sent.params, sent.timestamp)).toBe(signed);
    expect(ownerActionTokenId(signed)).toBe("62");
  });

  it("passes on which account signs, for each of the two", async () => {
    const email = steps();
    await performOwnerAction(input({ owner: EMAIL, account: "email" }), email.all);
    expect(email.sign.mock.calls[0][0]).toBe(EMAIL);
    expect(email.sign.mock.calls[0][3]).toBe("email");

    const phone = steps();
    await performOwnerAction(input({ owner: PHONE, account: "phone" }), phone.all);
    expect(phone.sign.mock.calls[0][0]).toBe(PHONE);
    expect(phone.sign.mock.calls[0][3]).toBe("phone");
  });

  it("builds the same text for both accounts: the account is not part of what is signed", async () => {
    const email = steps();
    const phone = steps();
    await performOwnerAction(input({ account: "email" }), email.all);
    await performOwnerAction(input({ account: "phone" }), phone.all);
    expect(email.sign.mock.calls[0][1]).toBe(phone.sign.mock.calls[0][1]);
  });
});

describe("no signature, nothing sent", () => {
  it.each([
    ["the person cancelled the unlock", named("UnlockCancelledError", "You cancelled, so nothing was changed.")],
    ["the phone has no screen lock", named("NoScreenLockError", "Set a screen lock on this phone first.")],
    ["the unlock failed", named("UnlockFailedError", "This phone couldn't confirm it's you.")],
    ["the email account does not hold the item", named("ItemNotHeldError", "Your email account doesn't hold this item.")],
    ["nobody is signed in", named("EmailAccountNotReadyError", "Your email account isn't ready on this phone.")],
    ["the text was refused", named("UnscopedMessageError", "Refusing to sign: not a TAG IT owner-action message.")],
  ])("%s", async (_name, refusal) => {
    const s = steps({ sign: jest.fn(async () => Promise.reject(refusal)) });
    const outcome = await performOwnerAction(input(), s.all);
    expect(s.submit).not.toHaveBeenCalled();
    expect(s.phases).toEqual(["signing"]);
    expect(outcome).toEqual({ ok: false, error: refusal.message });
  });

  it.each([
    ["an empty signature", ""],
    ["no signature", undefined],
    ["something that is not text", { signature: SIGNATURE }],
  ])("the signing step gave back %s", async (_name, answer) => {
    const s = steps({ sign: jest.fn(async () => answer) });
    const outcome = await performOwnerAction(input(), s.all);
    expect(s.submit).not.toHaveBeenCalled();
    expect(s.phases).toEqual(["signing"]);
    expect(outcome).toEqual({ ok: false, error: GENERIC_ERROR });
  });

  it("a failed send is told, and is not tried again by itself", async () => {
    const refusal = Object.assign(named("OwnerActionsApiError", "x"), { statusCode: 403 });
    const s = steps({ submit: jest.fn(async () => Promise.reject(refusal)) });
    const outcome = await performOwnerAction(input(), s.all);
    expect(s.sign).toHaveBeenCalledTimes(1);
    expect(s.submit).toHaveBeenCalledTimes(1);
    expect(outcome).toEqual({ ok: false, error: "Only the account that holds this item can do this." });
  });
});

describe("what the person is told when it fails", () => {
  it("our own refusals, in their own words", () => {
    for (const name of [
      "NoWalletError",
      "KeyInvalidatedError",
      "KeyMismatchError",
      "UnscopedMessageError",
      "UnknownAccountError",
      "ItemNotHeldError",
      "HolderCheckFailedError",
      "UnlockCancelledError",
      "NoScreenLockError",
      "UnlockFailedError",
      "EmailAccountNotReadyError",
      "EmailSignatureError",
      "NotAnOwnerActionError",
    ]) {
      expect(friendlyError(named(name, `words for ${name}`))).toBe(`words for ${name}`);
    }
  });

  it("one general line for anything else: the sign-in provider's own errors are never shown", () => {
    expect(friendlyError(named("PrivyClientError", "embedded_wallet_request_error: shopper@example.com"))).toBe(GENERIC_ERROR);
    expect(friendlyError(new Error("Network request failed"))).toBe(GENERIC_ERROR);
    expect(friendlyError(new TypeError("undefined is not a function"))).toBe(GENERIC_ERROR);
    expect(friendlyError("a string")).toBe(GENERIC_ERROR);
    expect(friendlyError(undefined)).toBe(GENERIC_ERROR);
    // A plain object with a matching name is not one of our errors.
    expect(friendlyError({ name: "UnlockCancelledError", message: "x" })).toBe(GENERIC_ERROR);
  });

  it("the server's answers, by status", () => {
    const api = (statusCode: number, message = "server words") => Object.assign(named("OwnerActionsApiError", message), { statusCode });
    expect(friendlyError(api(403))).toBe("Only the account that holds this item can do this.");
    expect(friendlyError(api(429))).toBe("Too many actions in a minute — please wait and try again.");
    expect(friendlyError(api(400, "Enter a price"))).toBe("Enter a price");
    expect(friendlyError(api(404, "No such item"))).toBe("No such item");
    expect(friendlyError(api(500))).toBe("The network is busy right now — please try again in a moment.");
    expect(friendlyError(api(403))).not.toMatch(/wallet|chain/i);
  });
});

describe("retire still waits 24 hours, whichever account signs", () => {
  it("asks the server for a plain retire: nothing in the text or the request skips the wait", async () => {
    const s = steps({ submit: jest.fn(async () => view({ action: "recycle", status: "scheduled", executeAt: "2026-12-27T00:00:00.000Z" })) });
    const outcome = await performOwnerAction(input({ action: "recycle", params: { reason: "end of life", method: "self" } }), s.all);

    const signed = s.sign.mock.calls[0][1] as string;
    expect(signed.split("\n")[2]).toBe("action: recycle");
    const sent = s.submit.mock.calls[0][0] as SubmitOwnerActionRequest;
    expect(Object.keys(sent).sort()).toEqual(["action", "owner", "params", "signature", "timestamp", "tokenId"]);
    expect(sent.action).toBe("recycle");
    expect(sent.params).toEqual({ reason: "end of life", method: "self" });
    // The server answers "scheduled", and that is what the screen gets: the app does not finish it itself.
    expect(outcome).toEqual({ ok: true, view: view({ action: "recycle", status: "scheduled", executeAt: "2026-12-27T00:00:00.000Z" }) });
  });

  it("sends the same request body for both accounts, with no account in it", async () => {
    const bodies: string[] = [];
    const realFetch = global.fetch;
    global.fetch = jest.fn(async (_url: unknown, init?: { body?: unknown }) => {
      bodies.push(String(init?.body));
      return { ok: true, status: 200, json: async () => ({ action: view({ action: "recycle", status: "scheduled" }) }) };
    }) as unknown as typeof fetch;
    try {
      for (const account of ["email", "phone"] as const) {
        await performOwnerAction(input({ action: "recycle", params: { reason: "end of life", method: "self" }, account }), {
          sign: async () => SIGNATURE,
          submit: submitOwnerAction,
          now: () => NOW,
          onPhase: () => undefined,
        });
      }
    } finally {
      global.fetch = realFetch;
    }
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toBe(bodies[1]);
    expect(Object.keys(JSON.parse(bodies[0])).sort()).toEqual(["action", "owner", "params", "signature", "source", "timestamp"]);
    expect(JSON.parse(bodies[0])).toMatchObject({ action: "recycle", source: "app", owner: EMAIL, timestamp: NOW });
  });

  it("says 24 hours, and offers only cancel while the wait runs", () => {
    expect(RECYCLE_GRACE_HOURS).toBe(24);
    expect(ACTION_COPY.recycle.blurb).toMatch(/after 24 hours; you can cancel/);
    const held = { stateCode: STATE.CLAIMED, isOwner: true, saleState: "not-listed" as const, pendingRecycle: false };
    expect(availableActions(held)).toEqual(["list", "flag", "recycle"]);
    expect(availableActions({ ...held, pendingRecycle: true })).toEqual(["cancel-recycle"]);
  });

  it("has no action that sends or transfers an item", () => {
    expect([...OWNER_ACTIONS]).toEqual(["flag", "list", "delist", "recycle", "cancel-recycle"]);
  });
});

describe("the item a message is about", () => {
  it("is read from the message itself", () => {
    expect(ownerActionTokenId(ownerActionMessage("62", "flag", { reason: "lost" }, NOW))).toBe("62");
    expect(ownerActionTokenId(ownerActionMessage(7n, "cancel-recycle", {}, NOW))).toBe("7");
  });

  it("is nothing for text that is not an owner-action message", () => {
    expect(ownerActionTokenId("Sign in to Example\nnonce: 1")).toBeNull();
    expect(ownerActionTokenId("TAG IT owner action\ntoken: 62\naction: transfer\nparams-sha256: none\nts: 1")).toBeNull();
    expect(ownerActionTokenId("TAG IT owner action\ntoken: 62x\naction: flag\nparams-sha256: none\nts: 1")).toBeNull();
    expect(ownerActionTokenId("")).toBeNull();
  });
});
