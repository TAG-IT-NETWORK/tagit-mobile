import { readFileSync } from "fs";
import { join } from "path";
import { freshTapOf, isSameTap, startTap, stillFresh, TAP_LIVES_MS, useFreshTap, type FreshTap } from "../fresh-tap";
import type { BrandPage } from "../api";
import { bareTap, type TapOutcome } from "../../tap/outcome";
import type { SunData } from "../../types/nfc";

const SUN: SunData = { uid: "", picc: "AA", ctr: "", cmac: "BB", tokenId: 0, rawUrl: "x", format: "encrypted" };
const PHONE = "a".repeat(64);
const passed = (state: string, over: Partial<TapOutcome> = {}) =>
  ({ ...bareTap("owned"), state, record: "65", stateCode: 4, ...over }) as TapOutcome;

describe("which taps are remembered", () => {
  it.each(["newForSale", "newNotForSale", "owned"])("a passed tap: %s", (state) => {
    expect(freshTapOf(passed(state), SUN, PHONE, 1000)).toEqual({
      record: "65", picc: "AA", cmac: "BB", device: PHONE, name: null, at: 1000, pages: [],
    });
  });

  it.each(["reported", "retired", "notReleased", "checkFailed", "linkUsed", "noProduct", "ourSide", "linkIncomplete", "privateItem"])(
    "not one that says %s",
    (state) => {
      expect(freshTapOf(passed(state), SUN, PHONE, 1000)).toBeNull();
    },
  );

  it("with the name the final result shows", () => {
    const product = { name: "Glasses" } as TapOutcome["product"];
    expect(freshTapOf(passed("owned", { product }), SUN, PHONE, 1000)?.name).toBe("Glasses");
  });

  it("not a look-up by number: no tag was tapped", () => {
    expect(freshTapOf({ ...passed("owned"), kind: "record" } as unknown as TapOutcome, SUN, PHONE, 1000)).toBeNull();
  });

  it("not without a phone value, an item number, or the tag's own two values", () => {
    expect(freshTapOf(passed("owned"), SUN, null, 1000)).toBeNull();
    expect(freshTapOf(passed("owned", { record: null }), SUN, PHONE, 1000)).toBeNull();
    expect(freshTapOf(passed("owned"), { ...SUN, picc: "" }, PHONE, 1000)).toBeNull();
    expect(freshTapOf(passed("owned"), { ...SUN, format: "plaintext" }, PHONE, 1000)).toBeNull();
  });
});

describe("ten minutes", () => {
  it("and then the button goes", () => {
    expect(TAP_LIVES_MS).toBe(600_000); // the server's own ten minutes
    expect(stillFresh({ at: 1000 }, 1000)).toBe(true);
    expect(stillFresh({ at: 1000 }, 1000 + TAP_LIVES_MS - 1)).toBe(true);
    expect(stillFresh({ at: 1000 }, 1000 + TAP_LIVES_MS)).toBe(false);
    expect(stillFresh({ at: 1000 }, 999)).toBe(false);
    expect(stillFresh(null, 1000)).toBe(false);
  });
});

describe("the tap on hand", () => {
  const A = SUN;
  const B: SunData = { ...SUN, picc: "CC", cmac: "DD" };
  const good = { outcome: passed("owned"), recordRead: true, device: PHONE };
  const offers = (...pages: BrandPage[]) => jest.fn(async (_tap: FreshTap) => pages);
  const settle = () => new Promise((r) => setTimeout(r, 0));
  const hand = () => useFreshTap.getState().tap;
  beforeEach(() => useFreshTap.setState({ tap: null, turn: 0 }));

  it("is the one that passed, with what its brand offers", async () => {
    startTap(A, 1000, offers("return", "shop"))(good);
    expect(hand()).toMatchObject({ picc: "AA", at: 1000, pages: [] });
    await settle();
    expect(hand()).toMatchObject({ picc: "AA", pages: ["return", "shop"] });
  });

  it("is dropped the moment a new check starts, whatever that one turns out to be", async () => {
    startTap(A, 1000, offers("return"))(good);
    await settle();
    const done = startTap(B, 2000, offers("return"));
    expect(hand()).toBeNull();
    done({ ...good, outcome: passed("reported") });
    await settle();
    expect(hand()).toBeNull();
  });

  it("is never an older one whose check was slow", async () => {
    const slow = offers("repair");
    const older = startTap(A, 1000, slow);
    startTap(B, 2000, offers("return"))(good);
    await settle();
    older(good);
    await settle();
    expect(hand()).toMatchObject({ picc: "CC", pages: ["return"] });
    expect(slow).not.toHaveBeenCalled();
  });

  it("never gets the pages of an older one", async () => {
    let answer: (pages: BrandPage[]) => void = () => {};
    startTap(A, 1000, () => new Promise((r) => (answer = r)))(good);
    startTap(B, 2000, offers("return"))(good);
    answer(["repair"]);
    await settle();
    expect(hand()).toMatchObject({ picc: "CC", pages: ["return"] });
  });

  it.each([
    ["an item its owner keeps private", { ...good, outcome: passed("privateItem", { product: null }) }],
    ["an item whose record could not be read: it may be private", { ...good, recordRead: false }],
    ["a phone with no value", { ...good, device: null }],
  ])("is none for %s, and nothing is asked", async (_what, result) => {
    const ask = offers("return");
    startTap(A, 1000, ask)(result);
    await settle();
    expect(hand()).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });

  it("offers nothing when the question about its pages fails", async () => {
    startTap(A, 1000, () => Promise.reject(new Error("x")))(good);
    await settle();
    expect(hand()).toMatchObject({ picc: "AA", pages: [] });
  });

  it("is told apart by the two values its tag wrote", () => {
    expect(isSameTap(null, A)).toBe(false);
    expect(isSameTap(A, { ...A })).toBe(true);
    expect(isSameTap(A, B)).toBe(false);
    expect(isSameTap(A, { ...A, cmac: "DD" })).toBe(false);
  });

  it("is kept in memory only: the file writes nothing to the phone", () => {
    const text = readFileSync(join(__dirname, "..", "fresh-tap.ts"), "utf8");
    expect(text).not.toMatch(/AsyncStorage|persist|SecureStore/);
  });
});
