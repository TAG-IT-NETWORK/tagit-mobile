import { PHONE_DATA } from "../phoneData";
import { PROFILE_LINKS } from "../profileLinks";

const text = (): string[] => [
  PHONE_DATA.intro,
  ...PHONE_DATA.stored.flatMap((s) => [s.title, s.body]),
  PHONE_DATA.sentTitle,
  ...PHONE_DATA.sent,
  PHONE_DATA.more,
];

describe("Profile words", () => {
  it("use plain words: no chain or token terms", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|base sepolia|erc|gas)\b/i;
    for (const t of text()) expect(t).not.toMatch(banned);
  });

  it("say the history keeps the last 20 checks, as src/services/history.ts does", () => {
    expect(PHONE_DATA.stored.some((s) => /last 20 checks/.test(s.title))).toBe(true);
  });

  it("say what email sign-in keeps on the phone, and that the email goes to the provider, not to us", () => {
    const signIn = PHONE_DATA.stored.find((s) => /sign-in/.test(s.title));
    expect(signIn?.body).toMatch(/address of your email account/);
    expect(signIn?.body).toMatch(/does not send your email to our servers/);
    expect(PHONE_DATA.sent.some((line) => /sign in with email/.test(line) && /Privy/.test(line) && /does not send them to our servers/.test(line))).toBe(true);
    expect(PHONE_DATA.sent.some((line) => /My items/.test(line) && /email account if you are signed in/.test(line))).toBe(true);
  });

  it("link only to our own site, over https", () => {
    for (const url of [...Object.values(PROFILE_LINKS), PHONE_DATA.privacyUrl]) {
      expect(url).toMatch(/^https:\/\/www\.tagit\.network\/[a-z]+$/);
    }
  });
});
