import golden from "./web-copy.golden.json";
import { APP_COPY, RECORD_STATES, TAP_RESULT_KIND, TAP_STATES, WEB_COPY, tapGaveNoAnswer, type TapStateKey } from "../copy";

/**
 * The app's words must be the web page's words (TAP-T11).
 *
 * web-copy.golden.json is every fixed word of tagit-dashboard
 * apps/verify/src/lib/consumer-copy.ts (TAP_STATES, RECORD_STATES, COPY
 * with its functions dropped, and TAP_RESULT_KIND), written out from that
 * file at 65500a5. To refresh it after the web words change: in apps/verify,
 * import the four from ./src/lib/consumer-copy and write
 * JSON.stringify({ TAP_STATES, RECORD_STATES, COPY, TAP_RESULT_KIND }, null, 2)
 * to this file, then update src/tap/copy.ts until this test passes.
 */

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Every leaf of `mine` must be at the same place, with the same value, in `web`. */
function differences(mine: Json, web: Json | undefined, path: string, out: string[]): string[] {
  if (typeof mine !== "object" || mine === null) {
    if (mine !== web) out.push(`${path}: app "${String(mine)}" / web "${String(web)}"`);
    return out;
  }
  if (typeof web !== "object" || web === null) {
    out.push(`${path}: missing on the web`);
    return out;
  }
  if (Array.isArray(mine)) {
    if (!Array.isArray(web) || web.length !== mine.length) out.push(`${path}: different length`);
    mine.forEach((item, i) => differences(item, (web as Json[])[i], `${path}[${i}]`, out));
    return out;
  }
  for (const key of Object.keys(mine)) {
    differences(mine[key]!, (web as { [k: string]: Json })[key], `${path}.${key}`, out);
  }
  return out;
}

describe("the app's words mirror the web page's", () => {
  it("has the same 12 tap states, in the same words", () => {
    expect(Object.keys(TAP_STATES)).toEqual(Object.keys(golden.TAP_STATES));
    expect(TAP_STATES).toEqual(golden.TAP_STATES);
    expect(Object.keys(TAP_STATES)).toHaveLength(12);
  });

  it("has the same record states, in the same words", () => {
    expect(Object.keys(RECORD_STATES)).toEqual(Object.keys(golden.RECORD_STATES));
    expect(RECORD_STATES).toEqual(golden.RECORD_STATES);
  });

  it("every shared phrase is word for word the web's", () => {
    expect(differences(WEB_COPY as unknown as Json, golden.COPY as unknown as Json, "COPY", [])).toEqual([]);
  });

  it("puts every tap state in the same kind of result as the web does", () => {
    expect(TAP_RESULT_KIND).toEqual(golden.TAP_RESULT_KIND);
  });

  it("says a tap gave no answer for a failed check, our side, an incomplete link and a used link only", () => {
    const noAnswer = (Object.keys(TAP_STATES) as TapStateKey[]).filter(tapGaveNoAnswer).sort();
    expect(noAnswer).toEqual(["checkFailed", "linkIncomplete", "linkUsed", "ourSide"]);
  });

  it("the Buy button reads like the web's", () => {
    expect(APP_COPY.buyButton("$49.50")).toBe("Buy now · $49.50");
  });

  it("uses one word per thing: none of the words the copy deck retired", () => {
    const all = JSON.stringify({ TAP_STATES, RECORD_STATES, WEB_COPY, APP_COPY: { ...APP_COPY, buyButton: APP_COPY.buyButton("$1"), recordNumber: APP_COPY.recordNumber("1") } });
    for (const banned of [/\bNFC\b/, /\bchip\b/i, /\btoken\b/i, /\bwallet\b/i, /\bscan\b/i, /\bUNVERIFIED\b/, /\bnonce\b/i, /\boracle\b/i, /\bmint/i, /\bCMAC\b/]) {
      expect(all).not.toMatch(banned);
    }
  });
});
