import { RECORD_STATES, TAP_STATES, WEB_COPY, type TapStateKey } from "../copy";
import { bareTap, outcomeFromRecord, outcomeFromShopperServer, withListing, type TapOutcome } from "../outcome";
import { checkingView, resultView, stepsDoneFor } from "../view";

const item = (stateCode: number, over: Record<string, unknown> = {}) => ({
  verified: stateCode === 3 || stateCode === 4,
  bound: true,
  uid: "04727B8AFF1890",
  tapCounter: 10,
  tapLink: "fresh",
  asset: {
    tokenId: "63",
    stateCode,
    name: "Day Cream",
    brand: "LOREAL",
    image: "https://media.tagit.network/i/abc/lg.webp",
    origin: "Germany",
  },
  ...over,
});
const tapped = (stateCode: number, over: Record<string, unknown> = {}) => outcomeFromShopperServer(200, item(stateCode, over));
const forSale = withListing(tapped(3), { kind: "listed", price: "$49.50" });

const ALL_TAP: Record<TapStateKey, TapOutcome> = {
  newForSale: forSale,
  newNotForSale: tapped(3),
  owned: tapped(4),
  notReleased: tapped(2),
  reported: tapped(5),
  retired: tapped(6),
  checkFailed: outcomeFromShopperServer(200, { verified: false, reason: "x" }),
  linkUsed: outcomeFromShopperServer(200, { verified: false, bound: true, uid: "04727B8AFF1890", tapCounter: 10, reason: "x", tapLink: "used" }),
  noProduct: outcomeFromShopperServer(200, { verified: false, bound: false, uid: "04727B8AFF1890", tapCounter: 2, reason: "x" }),
  ourSide: bareTap("ourSide"),
  linkIncomplete: bareTap("linkIncomplete"),
  privateItem: withListing(tapped(4), { kind: "private" }),
};

describe("the result screen, state by state", () => {
  it("covers all 12 states, each with the web page's verdict words", () => {
    expect(Object.keys(ALL_TAP).sort()).toEqual(Object.keys(TAP_STATES).sort());
    for (const key of Object.keys(ALL_TAP) as TapStateKey[]) {
      expect(ALL_TAP[key]).toMatchObject({ kind: "tap", state: key });
      const view = resultView(ALL_TAP[key]);
      expect([view.tone, view.headline, view.line]).toEqual([TAP_STATES[key].tone, TAP_STATES[key].headline, TAP_STATES[key].line]);
    }
  });

  it.each(Object.keys(ALL_TAP) as TapStateKey[])("%s", (key) => {
    expect(resultView(ALL_TAP[key])).toMatchSnapshot();
  });

  it("reported, retired and a failed check look different from each other", () => {
    const [reported, retired, failed] = [ALL_TAP.reported, ALL_TAP.retired, ALL_TAP.checkFailed].map((o) => resultView(o));
    expect(new Set([reported!.headline, retired!.headline, failed!.headline]).size).toBe(3);
    expect(new Set([reported!.tone, retired!.tone]).size).toBe(2);
    expect(JSON.stringify(reported!.sections)).not.toBe(JSON.stringify(retired!.sections));
    expect(JSON.stringify(reported!.sections)).not.toBe(JSON.stringify(failed!.sections));
    expect(reported!.chips).toEqual(["Reported"]);
    expect(retired!.chips).toEqual(["Retired"]);
    expect(failed!.chips).toEqual([]);
    // The item is shown under a warning; nothing is shown for a failed check.
    expect(reported!.product?.name).toBe("Day Cream");
    expect(retired!.product?.name).toBe("Day Cream");
    expect(failed!.product).toBeNull();
    expect(JSON.stringify(reported)).toContain("Please don't buy this item");
    expect(JSON.stringify(failed)).toContain("Tap the tag again");
  });

  it("the product comes first and the technical values last, in a drawer", () => {
    const view = resultView(forSale);
    expect(Object.keys(view).indexOf("product")).toBeLessThan(Object.keys(view).indexOf("technical"));
    expect(view.technical).toEqual({
      title: "Technical details",
      rows: [
        { label: "Record number", value: "63" },
        { label: "Record state", value: "Released for sale" },
        { label: "Tag ID", value: "04727B8AFF1890" },
        { label: "Times this tag was checked", value: "10" },
        { label: "Network", value: "Base Sepolia (test network)" },
      ],
    });
  });

  it("shows nothing that was made up on the phone, and none of the old cards' words", () => {
    for (const outcome of Object.values(ALL_TAP)) {
      const all = JSON.stringify(resultView(outcome));
      expect(all).not.toMatch(/nonce|challenge|oracle|signature|message hash|proof|CMAC|PICC|0x[0-9a-fA-F]{6}|undefined/i);
      // The old screen's two stamps, in capitals.
      expect(all).not.toMatch(/UNVERIFIED|VERIFIED/);
    }
  });

  it("a state with nothing read from the tag shows no tag rows", () => {
    expect(resultView(bareTap("checkFailed")).technical.rows).toEqual([{ label: "Network", value: "Base Sepolia (test network)" }]);
  });
});

describe("another way to get service", () => {
  const offered = (view: ReturnType<typeof resultView>) =>
    view.sections.filter((section) => section.title === WEB_COPY.otherWay.title);

  it("is offered exactly where the tap gave no answer, once, as the last thing to read", () => {
    const noAnswer: TapStateKey[] = ["checkFailed", "ourSide", "linkIncomplete", "linkUsed"];
    for (const key of Object.keys(ALL_TAP) as TapStateKey[]) {
      const view = resultView(ALL_TAP[key]);
      expect(offered(view).length).toBe(noAnswer.includes(key) ? 1 : 0);
      if (noAnswer.includes(key)) {
        const last = view.sections[view.sections.length - 1]!;
        expect(last.title).toBe(WEB_COPY.otherWay.title);
        expect(last.items).toEqual([{ title: null, body: WEB_COPY.otherWay.body }]);
      }
    }
  });

  it("is not shown on a record that was opened without a tap", () => {
    expect(offered(resultView(outcomeFromRecord(404, null)))).toHaveLength(0);
    expect(offered(resultView(outcomeFromRecord(0, null)))).toHaveLength(0);
  });
});

describe("price and Buy now", () => {
  it("a new item that is for sale gets its price on the button", () => {
    expect(resultView(forSale).buy).toEqual({ label: "Buy now · $49.50", hint: "Opens the secure checkout in your browser.", record: "63" });
    expect(resultView(forSale).chips).toEqual(["New", "For sale"]);
  });

  it.each((Object.keys(ALL_TAP) as TapStateKey[]).filter((k) => k !== "newForSale"))("no Buy button on %s", (key) => {
    expect(resultView(ALL_TAP[key]).buy).toBeNull();
  });

  it("never under a warning, even if a price were attached to it", () => {
    for (const outcome of [tapped(5), tapped(6), tapped(2), tapped(4), bareTap("checkFailed"), bareTap("linkUsed")]) {
      expect(resultView({ ...outcome, price: "$1.00" }).buy).toBeNull();
    }
  });
});

describe("a link opened again", () => {
  it("does not read 'checked just now', and says to tap again", () => {
    const view = resultView(tapped(3, { tapLink: "again" }));
    expect(view.headline).toBe("Authentic");
    expect(view.line).toBe("Checked with the brand's record");
    expect(view.note).toBe("You checked this a short while ago. Tap the tag again for a fresh check.");
    expect(JSON.stringify(view)).not.toContain("just now");
  });

  it("a first check has no such note", () => {
    expect(resultView(tapped(3)).note).toBeNull();
    expect(resultView(tapped(3)).line).toBe("Checked just now with the brand's record");
  });
});

describe("a private item", () => {
  it("is authentic and shows no product details", () => {
    const view = resultView(ALL_TAP.privateItem);
    expect(view).toMatchObject({ headline: "Authentic", line: "The owner keeps this item's details private", product: null, productNote: null, buy: null, chips: [] });
    expect(JSON.stringify(view)).not.toContain("Day Cream");
  });
});

describe("while it is not yet known whether the item is private", () => {
  it("shows the verdict and holds the product back", () => {
    const view = resultView(tapped(4), { detailsPending: true });
    expect(view).toMatchObject({ headline: "Authentic", product: null, productNote: null, chips: [], sections: [], buy: null });
    expect(JSON.stringify(view)).not.toMatch(/Day Cream|LOREAL|media\.tagit/);
  });

  it("shows it once the answer is in", () => {
    expect(resultView(tapped(4), { detailsPending: false }).product?.name).toBe("Day Cream");
    expect(resultView(tapped(4)).product?.name).toBe("Day Cream");
  });
});

describe("a passed check whose product details did not come", () => {
  it("still shows the result, with a plain note", () => {
    const view = resultView(tapped(3, { asset: { tokenId: "63", stateCode: 3 } }));
    expect(view.product).toEqual({ name: "This product", brand: null, image: null, origin: null });
    expect(view.productNote).toBe("We couldn't load this product's details just now. The result above still stands.");
  });
});

describe("when no tag was checked (the record)", () => {
  const record = (over: Record<string, unknown> = {}) =>
    outcomeFromRecord(200, { tokenId: "64", stateCode: 3, name: "Smart Glasses", product: { brand: "RAY BAN" }, price: { display: "$299.00", saleState: "listed" }, ...over });

  it("says so above the verdict, and never says Authentic", () => {
    for (const outcome of [record(), record({ stateCode: 4 }), record({ stateCode: 5 }), record({ stateCode: 6 }), record({ stateCode: 1 }), outcomeFromRecord(404, null), outcomeFromRecord(500, null), outcomeFromRecord(200, { tokenId: "64", restricted: true })]) {
      const view = resultView(outcome);
      expect(view.notice).toBe("No tag was checked. This is what the brand's record says.");
      expect(view.headline).toBe(RECORD_STATES[outcome.state as keyof typeof RECORD_STATES].headline);
      expect(JSON.stringify(view)).not.toMatch(/Authentic|Checked just now/);
    }
  });

  it.each([
    ["a new listed item", {}],
    ["an owned item", { stateCode: 4 }],
    ["a reported item", { stateCode: 5 }],
    ["a retired item", { stateCode: 6 }],
  ])("%s", (_name, over) => {
    expect(resultView(record(over))).toMatchSnapshot();
  });

  it("no record, and a record that did not load", () => {
    expect(resultView(outcomeFromRecord(404, null))).toMatchSnapshot();
    expect(resultView(outcomeFromRecord(0, null))).toMatchSnapshot();
  });

  it("a tap result has no such notice", () => {
    expect(resultView(tapped(3)).notice).toBeNull();
  });
});

describe("the checking state", () => {
  it("shows the web page's title and three steps", () => {
    expect(checkingView(false)).toEqual({
      title: "Checking your product…",
      line: "This usually takes a second or two.",
      steps: ["Reading the tag", "Confirming it's authentic", "Finding the product record"],
    });
  });

  it("says it is still checking during the second try", () => {
    expect(checkingView(true).line).toBe("Still checking. This can take a few seconds.");
  });
});

describe("Ask about this item", () => {
  it("is offered where the product is shown, with its record number", () => {
    expect(resultView(tapped(4)).ask).toEqual({ label: "Ask about this item", record: "63" });
  });

  it("is never offered for a private item, or before its privacy is known", () => {
    expect(resultView(ALL_TAP.privateItem).ask).toBeNull();
    expect(resultView(tapped(4), { detailsPending: true }).ask).toBeNull();
  });

  it("is never offered when the check gave no item", () => {
    for (const key of ["checkFailed", "linkUsed", "noProduct", "ourSide", "linkIncomplete"] as const) {
      expect(resultView(ALL_TAP[key]).ask).toBeNull();
    }
  });
});

describe("the checking frame's wrap-up", () => {
  it("ticks all three steps only when the tag passed and led to a record", () => {
    for (const key of ["newForSale", "newNotForSale", "owned", "privateItem", "notReleased", "reported", "retired"] as const) {
      expect(stepsDoneFor(ALL_TAP[key])).toBe(3);
    }
  });

  it("ticks only 'Reading the tag' when the check went no further", () => {
    for (const key of ["checkFailed", "linkUsed", "noProduct", "ourSide", "linkIncomplete"] as const) {
      expect(stepsDoneFor(ALL_TAP[key])).toBe(1);
    }
  });

  it("ticks nothing for a look-up by number: no tag was read", () => {
    expect(stepsDoneFor(outcomeFromRecord(200, { tokenId: "63", stateCode: 3 }))).toBe(0);
  });
});
