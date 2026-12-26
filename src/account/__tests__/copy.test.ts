import { ACCOUNT_COPY } from "../copy";

/** Every string in the deck, with functions called on a sample value. */
function words(node: unknown): string[] {
  if (typeof node === "string") return [node];
  if (typeof node === "function") return words((node as (arg: unknown) => unknown)(node.length ? sample(node) : undefined));
  if (typeof node === "object" && node !== null) return Object.values(node).flatMap(words);
  return [];
}

/** resendWait takes seconds; codeLead takes an email. */
function sample(fn: Function): unknown {
  return fn === ACCOUNT_COPY.signIn.resendWait ? 20 : "shopper@example.com";
}

describe("account words", () => {
  const all = words(ACCOUNT_COPY);

  it("use plain words: no chain or token terms", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|base sepolia|erc|gas|seed|private key)\b/i;
    expect(all.length).toBeGreaterThan(20);
    for (const t of all) expect(t).not.toMatch(banned);
  });

  it("make no claim about a product being genuine, and no promise about warranty", () => {
    for (const t of all) expect(t).not.toMatch(/\b(genuine|authentic|counterfeit|fake|warranty|guarantee[ds]?)\b/i);
  });

  it("name the two accounts the way the sign-off does", () => {
    expect(ACCOUNT_COPY.label).toEqual({ phone: "This phone", email: "Email account" });
  });

  it("say where the email goes, and claim only what this app does", () => {
    expect(ACCOUNT_COPY.signIn.privacy).toMatch(/only to sign you in/);
    expect(ACCOUNT_COPY.signIn.privacy).toMatch(/Privy/);
    expect(ACCOUNT_COPY.signIn.privacy).toMatch(/This app does not send it to TAG IT's servers/);
    // No statement about what any server stores: the app's code cannot show that.
    for (const t of all) expect(t).not.toMatch(/servers? (do|does) not (store|keep)|never stored?/i);
  });

  it("count seconds in the wait message", () => {
    expect(ACCOUNT_COPY.signIn.resendWait(1)).toBe("You can ask for a new code in 1 second.");
    expect(ACCOUNT_COPY.signIn.resendWait(20)).toBe("You can ask for a new code in 20 seconds.");
  });
});
