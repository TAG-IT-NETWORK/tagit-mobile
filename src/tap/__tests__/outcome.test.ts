import {
  afterRetry,
  bareTap,
  isAuthentic,
  listingNeededFor,
  listingOf,
  outcomeFromAppCheck,
  outcomeFromRecord,
  outcomeFromShopperServer,
  recordStateOfItem,
  withListing,
  type TapOutcome,
} from "../outcome";
import { historyRecordOf } from "../history-record";

const CHAIN = { id: 84532, name: "Base Sepolia" };
const item = (stateCode: number, over: Record<string, unknown> = {}) => ({
  verified: stateCode === 3 || stateCode === 4,
  bound: true,
  uid: "04727B8AFF1890",
  tapCounter: 10,
  asset: {
    tokenId: "63",
    stateCode,
    lifecycleState: "X",
    owner: "0xA155a6ce930cAcbBDfe830e802DA324555A9fAD4",
    timestamp: 1795460081,
    name: "LOREAL DAY Cream",
    image: "https://media.tagit.network/i/abc/lg.webp",
    brand: "LOREAL",
    origin: "Germany",
  },
  metadataHash: null,
  chain: CHAIN,
  tapLink: "fresh",
  ...over,
});
const stateOf = (o: TapOutcome) => `${o.kind}:${o.state}`;

describe("reading the shopper server's answer to a tap", () => {
  it.each([
    [1, "tap:notReleased"],
    [2, "tap:notReleased"],
    [3, "tap:newNotForSale"],
    [4, "tap:owned"],
    [5, "tap:reported"],
    [6, "tap:retired"],
    [0, "tap:noProduct"],
  ])("an item in registry state %i is %s", (code, expected) => {
    expect(stateOf(outcomeFromShopperServer(200, item(code)))).toBe(expected);
  });

  it("keeps the item, its product, the tag's id and its counter", () => {
    expect(outcomeFromShopperServer(200, item(3))).toEqual({
      kind: "tap",
      state: "newNotForSale",
      again: false,
      record: "63",
      stateCode: 3,
      product: {
        name: "LOREAL DAY Cream",
        brand: "LOREAL",
        image: "https://media.tagit.network/i/abc/lg.webp",
        origin: "Germany",
      },
      tagId: "04727B8AFF1890",
      timesChecked: 10,
      price: null,
    });
  });

  it("a reported, a retired and a failed check are three different results", () => {
    const states = [
      outcomeFromShopperServer(200, item(5)),
      outcomeFromShopperServer(200, item(6)),
      outcomeFromShopperServer(200, { verified: false, reason: "CMAC mismatch", chain: CHAIN }),
    ].map(stateOf);
    expect(states).toEqual(["tap:reported", "tap:retired", "tap:checkFailed"]);
    expect(new Set(states).size).toBe(3);
  });

  it("a real tag with no product, a used link and an incomplete link each say so", () => {
    expect(
      outcomeFromShopperServer(200, { verified: false, bound: false, uid: "04727B8AFF1890", tapCounter: 3, reason: "x", chain: CHAIN }),
    ).toMatchObject({ kind: "tap", state: "noProduct", tagId: "04727B8AFF1890", timesChecked: 3, product: null });
    expect(
      outcomeFromShopperServer(200, { verified: false, bound: true, uid: "04727B8AFF1890", tapCounter: 3, reason: "x", tapLink: "used", chain: CHAIN }),
    ).toMatchObject({ kind: "tap", state: "linkUsed", record: null, product: null });
    expect(stateOf(outcomeFromShopperServer(400, { verified: false, error: "missing picc" }))).toBe("tap:linkIncomplete");
  });

  it("a link opened again is marked as an earlier check", () => {
    expect(outcomeFromShopperServer(200, item(3, { tapLink: "again" }))).toMatchObject({ state: "newNotForSale", again: true });
    expect(outcomeFromShopperServer(200, item(3))).toMatchObject({ again: false });
  });

  it.each([
    ["the server could not finish (503)", 503, { verified: false, error: "We couldn't finish the check." }],
    ["a lookup failed (502)", 502, { verified: false, error: "Could not query chain." }],
    ["a 200 that carries an error", 200, { ...item(3), error: "oops" }],
    ["a page that is not an answer", 200, "<html>"],
    ["nothing", 200, null],
    ["a list", 200, [item(3)]],
    ["an answer with no verdict", 200, { asset: item(3).asset, tapLink: "fresh" }],
    ["an item on a link the server did not open", 200, item(3, { tapLink: undefined })],
    ["an item on a used link", 200, { ...item(3), tapLink: "weird" }],
    ["an item with no state", 200, item(3, { asset: { tokenId: "63" } })],
    ["an item with a made-up state", 200, item(3, { asset: { ...item(3).asset, stateCode: 99 } })],
    ["an item with no number", 200, item(3, { asset: { ...item(3).asset, tokenId: "abc" } })],
    ["an unknown status", 418, item(3)],
    ["a redirect", 302, item(3)],
  ])("%s is 'we couldn't finish the check', never a pass", (_name, status, body) => {
    const outcome = outcomeFromShopperServer(status, body);
    expect(stateOf(outcome)).toBe("tap:ourSide");
    expect(isAuthentic(outcome)).toBe(false);
    expect(outcome.product).toBeNull();
  });

  it("never says Authentic unless the server itself said verified", () => {
    for (const code of [3, 4]) {
      const outcome = outcomeFromShopperServer(200, item(code, { verified: false }));
      expect(stateOf(outcome)).toBe("tap:ourSide");
    }
    // A warning does not need the flag: the server never sets it for those.
    expect(stateOf(outcomeFromShopperServer(200, item(5, { verified: false })))).toBe("tap:reported");
  });

  it("never crashes on a hostile or half-empty answer", () => {
    const junk: unknown[] = [undefined, 0, "", [], {}, { asset: null }, { asset: [] }, { asset: "x", verified: true }, { verified: true, asset: {}, tapLink: "fresh" }, { verified: "yes" }, { __proto__: { verified: true } }];
    for (const body of junk) {
      for (const status of [200, 400, 500, 0]) {
        expect(() => outcomeFromShopperServer(status, body)).not.toThrow();
        expect(() => outcomeFromAppCheck(status, body)).not.toThrow();
        expect(() => outcomeFromRecord(status, body)).not.toThrow();
        expect(isAuthentic(outcomeFromShopperServer(status, body))).toBe(false);
      }
    }
  });

  it("cleans what it shows: hidden characters, endless text, unsafe pictures, odd ids", () => {
    const zeroWidth = String.fromCharCode(0x200b);
    const rightToLeft = String.fromCharCode(0x202e);
    const outcome = outcomeFromShopperServer(
      200,
      item(3, {
        uid: "04:72:7b:8a:ff:18:90",
        tapCounter: -4,
        asset: {
          ...item(3).asset,
          name: `  Day${zeroWidth} Cream${rightToLeft}\u0000  `,
          brand: "B".repeat(500),
          image: "javascript:alert(1)",
          origin: 7,
        },
      }),
    );
    expect(outcome.product).toEqual({ name: "Day Cream", brand: "B".repeat(80), image: null, origin: null });
    expect(outcome.tagId).toBe("04727B8AFF1890");
    expect(outcome.timesChecked).toBeNull();
    expect(outcomeFromShopperServer(200, item(3, { uid: "<script>" })).tagId).toBeNull();
    for (const image of ["http://media.tagit.network/a.png", "file:///etc/passwd", "https://x.example/a b.png", "https://x.example/\"onerror=", 5]) {
      expect(outcomeFromShopperServer(200, item(3, { asset: { ...item(3).asset, image } })).product?.image ?? null).toBeNull();
    }
  });

  it("a product with nothing to show is no product", () => {
    const bare = { tokenId: "63", stateCode: 3 };
    expect(outcomeFromShopperServer(200, item(3, { asset: bare })).product).toBeNull();
  });
});

describe("reading the app's own check (a tag that shows its id)", () => {
  const signed = {
    verified: true,
    asset: { tokenId: "58", stateCode: 4, lifecycleState: "CLAIMED", owner: "0x1", timestamp: 1, name: "PDRN Cream" },
    proof: { scheme: "TAGIT_TAP_PROOF_V1", signature: "0xabc", messageHash: "0xdef", oracleAddress: "0x8aE1", counter: 12, timestamp: 1 },
    chain: CHAIN,
    elapsedMs: 5,
  };
  const unsigned = { ...signed, proof: { scheme: null, signature: "0x", messageHash: "0x", oracleAddress: "0x0000000000000000000000000000000000000000", counter: 5, timestamp: 1 } };

  it("a signed answer is a passed check", () => {
    expect(outcomeFromAppCheck(200, signed)).toMatchObject({ kind: "tap", state: "owned", record: "58", timesChecked: 12 });
  });

  it("an UNSIGNED answer is only the record: it never says Authentic", () => {
    for (const body of [unsigned, { ...signed, proof: undefined }, { ...signed, proof: { ...signed.proof, scheme: "" } }, { ...signed, proof: { ...signed.proof, scheme: 1 } }]) {
      const outcome = outcomeFromAppCheck(200, body);
      expect(outcome).toMatchObject({ kind: "record", state: "registered", record: "58", timesChecked: null });
      expect(isAuthentic(outcome)).toBe(false);
    }
  });

  it.each([
    ["CMAC_INVALID", 400, "tap:checkFailed"],
    ["TAG_NOT_THIS_ITEM", 409, "tap:checkFailed"],
    ["TAG_LOOKUP_FAILED", 502, "tap:ourSide"],
    ["UNAUTHORIZED", 401, "tap:ourSide"],
    ["RATE_LIMITED", 429, "tap:ourSide"],
    ["constructor", 400, "tap:ourSide"],
  ])("a refusal %s reads as %s, with no item and no crash", (error, status, expected) => {
    const outcome = outcomeFromAppCheck(status, { error, message: "x" });
    expect(stateOf(outcome)).toBe(expected);
    expect(outcome.record).toBeNull();
    expect(stateOf(outcomeFromAppCheck(status, { code: error }))).toBe(expected);
  });

  it("a signed answer still needs the server's own yes to say Authentic", () => {
    expect(stateOf(outcomeFromAppCheck(200, { ...signed, verified: false }))).toBe("tap:ourSide");
    expect(stateOf(outcomeFromAppCheck(200, { ...signed, verified: false, asset: { ...signed.asset, stateCode: 5 } }))).toBe("tap:reported");
  });
});

describe("reading a record with no tag involved", () => {
  const record = {
    tokenId: "64",
    owner: "0x458B…Cb3D",
    stateCode: 3,
    lifecycleState: "ACTIVATED",
    name: "RAY BAN Smart Glasses",
    image: "https://media.tagit.network/i/x/lg.webp",
    product: { name: "RAY BAN Smart Glasses", brand: "RAY BAN", origin: "Italy" },
    price: { display: "$299.00", saleState: "listed", priceUsdc6: "299000000" },
  };

  it("says what the record says, with the price of a new listed item", () => {
    expect(outcomeFromRecord(200, record)).toEqual({
      kind: "record",
      state: "registered",
      record: "64",
      stateCode: 3,
      product: { name: "RAY BAN Smart Glasses", brand: "RAY BAN", image: "https://media.tagit.network/i/x/lg.webp", origin: "Italy" },
      tagId: null,
      timesChecked: null,
      price: "$299.00",
    });
  });

  it("an owned item listed by its owner shows no price here", () => {
    expect(outcomeFromRecord(200, { ...record, stateCode: 4 }).price).toBeNull();
  });

  it.each([
    [404, { error: "NOT_FOUND" }, "record:noRecord"],
    [500, null, "record:notLoaded"],
    [0, null, "record:notLoaded"],
    [200, { tokenId: "64", restricted: true }, "record:privateItem"],
    [200, { tokenId: "64" }, "record:notLoaded"],
    [200, { stateCode: 3 }, "record:notLoaded"],
    [200, { ...record, stateCode: 5 }, "record:reported"],
    [200, { ...record, stateCode: 6 }, "record:retired"],
    [200, { ...record, stateCode: 1 }, "record:notReleased"],
  ])("status %i reads as expected (%#)", (status, body, expected) => {
    const outcome = outcomeFromRecord(status, body);
    expect(stateOf(outcome)).toBe(expected);
    expect(isAuthentic(outcome)).toBe(false);
  });

  it("maps every registry state", () => {
    expect([0, 1, 2, 3, 4, 5, 6, null].map(recordStateOfItem)).toEqual([
      "noRecord", "notReleased", "notReleased", "registered", "registered", "reported", "retired", "noRecord",
    ]);
  });
});

describe("the listing", () => {
  it.each([
    [{ price: { display: "$49.50", saleState: "listed" } }, { kind: "listed", price: "$49.50" }],
    [{ price: { display: "$1,250.00", saleState: "listed" } }, { kind: "listed", price: "$1,250.00" }],
    [{ price: { display: null, saleState: "listed" } }, { kind: "unknown" }],
    [{ price: { display: "49.50", saleState: "listed" } }, { kind: "unknown" }],
    [{ price: { display: "$49.50<b>", saleState: "listed" } }, { kind: "unknown" }],
    [{ price: { display: "$49.50", saleState: "not_for_sale" } }, { kind: "not-listed" }],
    [{ price: { display: "$49.50", saleState: "sold" } }, { kind: "not-listed" }],
    [{ price: { display: "$49.50", saleState: "LISTED" } }, { kind: "unknown" }],
    [{ restricted: true, price: { display: "$49.50", saleState: "listed" } }, { kind: "private" }],
    [{ stateCode: 4, name: "Day Cream" }, { kind: "unpriced" }],
    [{ stateCode: 4, saleState: "LISTED" }, { kind: "unknown" }],
    [{ stateCode: 4, restricted: true }, { kind: "private" }],
    // What the server sends for a private item, should its mark ever be missing.
    [{ tokenId: "64", name: "TAG IT Protected Asset", verification: { status: "protected" } }, { kind: "unknown" }],
    [{}, { kind: "unknown" }],
    [null, { kind: "unknown" }],
  ])("%j → %j", (body, expected) => {
    expect(listingOf(body)).toEqual(expected);
  });

  const passed = (state: "newNotForSale" | "owned") => outcomeFromShopperServer(200, item(state === "owned" ? 4 : 3));

  it("a new item that is listed becomes for sale, with its price", () => {
    expect(withListing(passed("newNotForSale"), { kind: "listed", price: "$49.50" })).toMatchObject({ state: "newForSale", price: "$49.50" });
  });

  it("an owned item is never offered for sale here", () => {
    expect(withListing(passed("owned"), { kind: "listed", price: "$49.50" })).toMatchObject({ state: "owned", price: null });
  });

  it("a private item shows no details", () => {
    for (const state of ["newNotForSale", "owned"] as const) {
      expect(withListing(passed(state), { kind: "private" })).toMatchObject({ state: "privateItem", product: null, price: null });
    }
  });

  it("an unknown or absent listing changes nothing", () => {
    for (const listing of [{ kind: "unknown" }, { kind: "not-listed" }, { kind: "unpriced" }] as const) {
      expect(withListing(passed("newNotForSale"), listing)).toEqual(passed("newNotForSale"));
    }
  });

  it("can never turn a warning, a failure or a record into something to buy", () => {
    const listed = { kind: "listed", price: "$1.00" } as const;
    const others: TapOutcome[] = [
      outcomeFromShopperServer(200, item(5)),
      outcomeFromShopperServer(200, item(6)),
      outcomeFromShopperServer(200, item(1)),
      bareTap("checkFailed"),
      bareTap("linkUsed"),
      bareTap("ourSide"),
      bareTap("noProduct"),
      bareTap("linkIncomplete"),
      outcomeFromRecord(200, { tokenId: "64", stateCode: 3 }),
    ];
    for (const outcome of others) {
      expect(withListing(outcome, listed)).toEqual(outcome);
      expect(withListing(outcome, { kind: "private" })).toEqual(outcome);
    }
  });
});

describe("which results wait for their listing before anything is saved", () => {
  it("a passed new or owned item does, by its record number", () => {
    expect(listingNeededFor(outcomeFromShopperServer(200, item(3)))).toBe("63");
    expect(listingNeededFor(outcomeFromShopperServer(200, item(4)))).toBe("63");
  });

  it("nothing else does", () => {
    for (const outcome of [
      outcomeFromShopperServer(200, item(5)),
      outcomeFromShopperServer(200, item(6)),
      outcomeFromShopperServer(200, item(1)),
      bareTap("checkFailed"),
      bareTap("ourSide"),
      bareTap("newNotForSale"), // passed, but with no record to ask about
      outcomeFromRecord(200, { tokenId: "64", stateCode: 3 }),
      withListing(outcomeFromShopperServer(200, item(4)), { kind: "private" }),
      withListing(outcomeFromShopperServer(200, item(3)), { kind: "listed", price: "$1.00" }),
    ]) {
      expect(listingNeededFor(outcome)).toBeNull();
    }
  });

  it("what is saved for a private item carries no product name", () => {
    const first = outcomeFromShopperServer(200, item(4));
    expect(first.product?.name).toBe("LOREAL DAY Cream");
    const final = withListing(first, { kind: "private" });
    const line = historyRecordOf(final, null, new Date("2026-11-28T12:00:00.000Z"), 5);
    expect(line).toMatchObject({ headline: "Authentic", productName: null, verified: true });
    expect(JSON.stringify(line)).not.toContain("LOREAL");
  });
});

describe("after one retry", () => {
  it("'already used' on the second try is our side, not an expired check", () => {
    const used = outcomeFromShopperServer(200, { verified: false, bound: true, uid: "04727B8AFF1890", tapCounter: 3, reason: "x", tapLink: "used" });
    expect(stateOf(used)).toBe("tap:linkUsed");
    expect(afterRetry(used)).toEqual(bareTap("ourSide"));
  });

  it("every other second answer stands as it is", () => {
    for (const outcome of [outcomeFromShopperServer(200, item(3)), outcomeFromShopperServer(200, item(5)), bareTap("checkFailed"), bareTap("ourSide")]) {
      expect(afterRetry(outcome)).toEqual(outcome);
    }
  });
});

describe("what counts as authentic", () => {
  it("only a passed tap", () => {
    const yes = ["newForSale", "newNotForSale", "owned", "privateItem"] as const;
    const no = ["notReleased", "reported", "retired", "checkFailed", "linkUsed", "noProduct", "ourSide", "linkIncomplete"] as const;
    for (const state of yes) expect(isAuthentic(bareTap(state))).toBe(true);
    for (const state of no) expect(isAuthentic(bareTap(state))).toBe(false);
    expect(isAuthentic(outcomeFromRecord(200, { tokenId: "64", stateCode: 3 }))).toBe(false);
  });
});
