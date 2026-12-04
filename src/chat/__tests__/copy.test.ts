import { ASK_COPY } from "../copy";

const ALL = JSON.stringify({
  ...ASK_COPY,
  itemFallback: ASK_COPY.itemFallback("1"),
  recordLine: ASK_COPY.recordLine("1"),
  checkedAgo: ASK_COPY.checkedAgo("just now"),
});

describe("the Ask screens' words", () => {
  it("use one word per thing, and no chain or protocol terms", () => {
    for (const banned of [/\bNFC\b/, /\bchip\b/i, /\btoken\b/i, /\bwallet\b/i, /\bscan\b/i, /\basset\b/i, /\bNFT\b/, /\bblockchain\b/i, /\bon-chain\b/i, /\bmint/i]) {
      expect(ALL).not.toMatch(banned);
    }
  });

  it("never suggest the assistant checks an item: a tap is the only check", () => {
    for (const claim of [/\bauthentic/i, /\bgenuine\b/i, /\bverif/i, /\bfake\b/i, /\bcounterfeit/i]) {
      expect(ALL).not.toMatch(claim);
    }
    expect(ASK_COPY.recordNote).toMatch(/Only a tap/);
  });

  it("never invite a warranty promise", () => {
    expect(ALL).not.toMatch(/warrant/i);
  });
});
