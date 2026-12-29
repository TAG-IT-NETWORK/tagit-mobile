import { readFileSync } from "fs";
import { join } from "path";
import { freshTapOf, isSameTap, stillFresh, TAP_LIVES_MS, useFreshTap } from "../fresh-tap";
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
    expect(stillFresh({ at: 1000 }, 1000)).toBe(true);
    expect(stillFresh({ at: 1000 }, 1000 + TAP_LIVES_MS - 1)).toBe(true);
    expect(stillFresh({ at: 1000 }, 1000 + TAP_LIVES_MS)).toBe(false);
    expect(stillFresh({ at: 1000 }, 999)).toBe(false);
    expect(stillFresh(null, 1000)).toBe(false);
  });
});

describe("the tap on hand", () => {
  const tap = freshTapOf(passed("owned"), SUN, PHONE, 1000)!;
  const other = { ...tap, picc: "CC" };
  beforeEach(() => useFreshTap.setState({ tap: null }));

  it("learns what the brand offers and the item's name", () => {
    useFreshTap.getState().remember(tap);
    useFreshTap.getState().learn(tap, { pages: ["return"] });
    useFreshTap.getState().learn(tap, { name: "Glasses" });
    expect(useFreshTap.getState().tap).toMatchObject({ pages: ["return"], name: "Glasses" });
  });

  it("a slow answer about an earlier tap never lands on a newer one", () => {
    useFreshTap.getState().remember(tap);
    useFreshTap.getState().remember(other);
    useFreshTap.getState().learn(tap, { pages: ["return"], name: "The wrong item" });
    expect(useFreshTap.getState().tap).toEqual(other);
    expect(isSameTap(tap, other)).toBe(false);
  });

  it("is kept in memory only: the file writes nothing to the phone", () => {
    const text = readFileSync(join(__dirname, "..", "fresh-tap.ts"), "utf8");
    expect(text).not.toMatch(/AsyncStorage|persist|SecureStore/);
  });
});
