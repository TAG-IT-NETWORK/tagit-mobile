import { historyRecordOf, historyWords } from "../history-record";
import { bareTap, outcomeFromRecord, outcomeFromShopperServer } from "../outcome";
import type { SunData } from "../../types/nfc";

const SUN: SunData = { uid: "", picc: "83FC71C1CD9F31A80D8B6FB26CB571CC", ctr: "", cmac: "72DAD10B23CD1E31", tokenId: 0, rawUrl: "x", format: "encrypted" };
const AT = new Date("2026-11-28T12:00:00.000Z");
const passed = outcomeFromShopperServer(200, {
  verified: true, bound: true, uid: "04727B8AFF1890", tapCounter: 10, tapLink: "fresh",
  asset: { tokenId: "63", stateCode: 4, name: "Day Cream" },
});

describe("the history line of a check", () => {
  it("keeps the verdict as it was shown", () => {
    expect(historyRecordOf(passed, SUN, AT, 812.4)).toEqual({
      id: `${AT.getTime().toString(36)}-${(812).toString(36)}`,
      timestamp: "2026-11-28T12:00:00.000Z",
      tokenId: 63,
      verified: true,
      lifecycleState: "CLAIMED",
      chainName: "Base Sepolia",
      elapsedMs: 812,
      headline: "Authentic",
      tone: "ok",
      productName: "Day Cream",
      sunData: { uid: "04727B8AFF1890", ctr: "", cmac: "" },
    });
  });

  it("stores nothing made up on the phone and not the tag's secret values", () => {
    const line = JSON.stringify(historyRecordOf(passed, SUN, AT, 5));
    expect(line).not.toContain("challenge");
    expect(line).not.toContain("nonce");
    expect(line).not.toContain(SUN.picc);
    expect(line).not.toContain(SUN.cmac);
  });

  it.each([
    [bareTap("checkFailed"), "We couldn't verify this tag", "bad", false],
    [bareTap("ourSide"), "We couldn't finish the check", "warn", false],
    [bareTap("linkUsed"), "This check has expired", "warn", false],
    [outcomeFromRecord(200, { tokenId: "64", stateCode: 3 }), "Registered product", "neutral", false],
  ])("a result that did not pass is never saved as one that did (%#)", (outcome, headline, tone, verified) => {
    expect(historyRecordOf(outcome, null, AT, 1)).toMatchObject({ headline, tone, verified, sunData: null });
  });

  it("a result with no item has record 0 and an unknown state", () => {
    expect(historyRecordOf(bareTap("checkFailed"), SUN, AT, -5)).toMatchObject({ tokenId: 0, lifecycleState: "UNKNOWN", elapsedMs: 0, productName: null });
  });

  it("reads a line in plain words, and an older line too", () => {
    expect(historyWords(historyRecordOf(passed, SUN, AT, 1))).toBe("Authentic");
    expect(historyWords({ verified: true })).toBe("Authentic");
    expect(historyWords({ verified: false })).toBe("Not confirmed");
    expect(historyWords({ verified: false, headline: "" })).toBe("Not confirmed");
  });
});
