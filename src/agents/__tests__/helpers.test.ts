import { AGENTS, AGENTS_COPY, agentById } from "../helpers";

const allText = (): string[] => [
  ...AGENTS.flatMap((a) => [a.name, a.line, a.about, a.question ?? "", a.soon ?? ""]),
  ...Object.values(AGENTS_COPY),
];

describe("the shopper's agents", () => {
  it("are the five after-sale helpers, in order", () => {
    expect(AGENTS.map((a) => a.id)).toEqual(["return", "warranty", "repair", "shopping", "selling"]);
    expect(agentById("repair")?.name).toBe("Repair agent");
    expect(agentById("nope")).toBeUndefined();
  });

  it("the four service agents ask about the item and say what is not there yet", () => {
    for (const a of AGENTS.filter((x) => x.id !== "selling")) {
      expect(a.question).toMatch(/\?$/);
      expect(a.soon).toMatch(/^Coming next: /);
      expect(a.ownedOnly).toBe(false);
    }
  });

  it("the selling agent only takes items you own, and never sells on its own", () => {
    const s = agentById("selling")!;
    expect(s.ownedOnly).toBe(true);
    expect(s.question).toBeNull();
    expect(s.about).toMatch(/never sells on its own/);
  });

  it("use plain words: no chain or token terms", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|base sepolia|erc|gas)\b/i;
    for (const t of allText()) expect(t).not.toMatch(banned);
  });

  it("never claim the product is genuine or that a warranty moves with it", () => {
    for (const t of allText()) {
      expect(t).not.toMatch(/\b(authentic|genuine|counterfeit|fake|verif)/i);
      expect(t).not.toMatch(/warranty (moves|transfers|follows)/i);
    }
  });
});
