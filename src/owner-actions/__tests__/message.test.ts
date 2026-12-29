import {
  CLEAR_REASONS,
  PRICE_RE,
  canonicalParams,
  clearRequestMessage,
  isOwnerActionMessage,
  ownerActionKindOf,
  ownerActionMessage,
  ownerActionTokenId,
  paramsDigest,
  type ClearReason,
} from "../message";
import { MESSAGE_SCOPE, hostOf } from "../scope";

// Golden vectors produced by tagit-services src/owner-actions/service.ts
// (node:crypto sha256) on 2026-09-10 — app ↔ server parity, byte for byte.
const TS = 1757500000000;

describe("ownerActionMessage (app ↔ server parity)", () => {
  it("flag with reason + note", () => {
    expect(ownerActionMessage("55", "flag", { reason: "stolen", note: "Taken from my car in Boston" }, TS)).toBe(
      "TAG IT owner action\ntoken: 55\naction: flag\nparams-sha256: 9803284b5d251036736dd13c9b23726d0f652a490dbf451e2f792907d5f8f417\nts: 1757500000000",
    );
  });
  it("list — empty / null params are dropped before hashing", () => {
    expect(ownerActionMessage(55n, "list", { currency: "USD", price: "25.00", empty: "", nil: null }, TS)).toBe(
      "TAG IT owner action\ntoken: 55\naction: list\nparams-sha256: 735af188dbc36e5dc94896db478384f34189f2fa65b0a8e4003038f754b49a58\nts: 1757500000000",
    );
  });
  it("delist with {} and recycle with undefined both digest to 'none'", () => {
    expect(ownerActionMessage("58", "delist", {}, TS)).toBe(
      "TAG IT owner action\ntoken: 58\naction: delist\nparams-sha256: none\nts: 1757500000000",
    );
    expect(ownerActionMessage("58", "recycle", undefined, TS)).toBe(
      "TAG IT owner action\ntoken: 58\naction: recycle\nparams-sha256: none\nts: 1757500000000",
    );
  });
});

describe("canonicalParams / paramsDigest", () => {
  it("sorts keys and drops undefined", () => {
    expect(canonicalParams({ b: 2, a: "x", c: undefined })).toBe('{"a":"x","b":2}');
    expect(paramsDigest({ b: 2, a: "x" })).toBe("768ca668c0f84dd39bf269e25c9a3f0af4812e41026b6fead9a2666078ef16f6");
  });
  it("is order-independent", () => {
    expect(paramsDigest({ reason: "lost", method: "self" })).toBe(paramsDigest({ method: "self", reason: "lost" }));
  });
});

describe("isOwnerActionMessage (signer scope fence)", () => {
  it("accepts exactly the canonical shape", () => {
    expect(isOwnerActionMessage(ownerActionMessage("1", "flag", { reason: "x" }, TS))).toBe(true);
    expect(isOwnerActionMessage(ownerActionMessage("1", "cancel-recycle", {}, TS))).toBe(true);
  });
  it("rejects anything else — permits, logins, extra lines, wrong prefix", () => {
    expect(isOwnerActionMessage("Sign in to Example\nnonce: 1")).toBe(false);
    expect(isOwnerActionMessage("TAG IT owner action\ntoken: 1\naction: transfer\nparams-sha256: none\nts: 1")).toBe(false);
    expect(isOwnerActionMessage(ownerActionMessage("1", "flag", {}, TS) + "\nextra")).toBe(false);
    expect(isOwnerActionMessage("TAG IT owner action\ntoken: 1\naction: flag\nparams-sha256: zz\nts: 1")).toBe(false);
  });
});

describe("the request to clear a report: a longer text that names where it counts (finding G2)", () => {
  // The server's own pinned value (tagit-services
  // src/owner-actions/__tests__/clear-request.test.ts): the two repos must agree byte for byte.
  const PINNED = [
    "TAG IT owner action",
    "token: 65",
    "action: request-clear",
    "params-sha256: 21462011bc419c435ce181ee6105651840fb4940bd9664be3a52a9cc42c9bd4c",
    "chain: 84532",
    "contract: 0x3adc7efdb58ae85483eff5d4966d916185f31d1d",
    "host: api.tagit.network",
    "ts: 1767009600000",
  ];
  const text = PINNED.join("\n");
  const withLine = (at: number, line: string) => PINNED.map((l, i) => (i === at ? line : l)).join("\n");

  it("is the server's text, byte for byte", () => {
    expect(clearRequestMessage("65", "found-it", 1767009600000)).toBe(text);
    expect(clearRequestMessage(65n, "found-it", 1767009600000)).toBe(text);
  });

  it("the signer takes it for each of the three reasons, and reads the item and the action from it", () => {
    for (const reason of CLEAR_REASONS) expect(isOwnerActionMessage(clearRequestMessage("65", reason, TS))).toBe(true);
    expect(ownerActionKindOf(text)).toBe("request-clear");
    expect(ownerActionTokenId(text)).toBe("65");
  });

  it.each([
    ["another chain", withLine(4, "chain: 8453")],
    ["another registry", withLine(5, "contract: 0x2222222222222222222222222222222222222222")],
    ["another server", withLine(6, "host: api.example.com")],
    ["a reason that is not one of the three", withLine(3, `params-sha256: ${paramsDigest({ reason: "found it, call me" })}`)],
    ["no reason", withLine(3, "params-sha256: none")],
    ["one of the five other actions in the longer text", withLine(2, "action: recycle")],
    ["an action the app does not have", withLine(2, "action: transfer")],
    ["a line more", `${text}\nextra: 1`],
    ["no server named", PINNED.filter((_, i) => i !== 6).join("\n")],
    ["the shorter text", [PINNED[0], PINNED[1], PINNED[2], PINNED[3], PINNED[7]].join("\n")],
    ["an item that is not a number", withLine(1, "token: 65x")],
    ["a time that is not a number", withLine(7, "ts: now")],
    ["another first line", withLine(0, "Sign in to Example")],
  ])("the signer refuses %s", (_name, other) => {
    expect(isOwnerActionMessage(other)).toBe(false);
    expect(ownerActionKindOf(other)).toBeNull();
    expect(ownerActionTokenId(other)).toBeNull();
  });

  it("a text made for elsewhere, or with other words, is refused by the signer too", () => {
    expect(isOwnerActionMessage(clearRequestMessage("65", "found-it", TS, { ...MESSAGE_SCOPE, chainId: 1 }))).toBe(false);
    expect(isOwnerActionMessage(clearRequestMessage("65", "my own words" as ClearReason, TS))).toBe(false);
  });

  it("names the server this build talks to", () => {
    expect(MESSAGE_SCOPE).toEqual({ chainId: 84532, contract: "0x3adc7efdb58ae85483eff5d4966d916185f31d1d", host: "api.tagit.network" });
    expect(hostOf("https://API.tagit.network/api/v1?x=1#y")).toBe("api.tagit.network");
    expect(hostOf("http://localhost:3100")).toBe("localhost:3100");
  });
});

describe("PRICE_RE (server rule)", () => {
  it.each(["25", "19.99", "0.000001", "123456789012.5"])("accepts %s", (p) => expect(PRICE_RE.test(p)).toBe(true));
  it.each(["", "-1", "1.1234567", "1e3", "$25", "25,00"])("rejects %s", (p) => expect(PRICE_RE.test(p)).toBe(false));
});
