import { readFileSync } from "fs";
import { join } from "path";
import { BRAND_PAGE_COPY, problemText } from "../copy";

const src = (path: string) => readFileSync(join(__dirname, "..", "..", path), "utf8");

describe("the words for the brand's own pages", () => {
  it("are the web tap page's own for the four buttons", () => {
    expect(BRAND_PAGE_COPY.buttons).toEqual({
      return: "Start a return",
      warranty: "Check warranty",
      repair: "Book a repair",
      shop: "Shop again",
    });
  });

  it("use plain words, and promise nothing for the brand", () => {
    const all = [
      ...Object.values(BRAND_PAGE_COPY.buttons),
      ...Object.values(BRAND_PAGE_COPY).map((v) => (typeof v === "string" ? v : "")),
      ...(["tap-again", "not-offered", "too-many", "later"] as const).map(problemText),
    ];
    for (const t of all) {
      expect(t).not.toMatch(/\b(nfc|chip|token|wallet|blockchain|on-?chain|crypto|nft|usdc|gas)\b/i);
      expect(t).not.toMatch(/\b(authentic|genuine|counterfeit|guarantee|refund)/i);
    }
  });
});

describe("where an address can be opened", () => {
  it("one component opens it, in the phone's own browser, and only through the checked press", () => {
    const button = src("components/BrandPages.tsx");
    expect(button).toMatch(/pressBrandPage\(tap, page, afterSaleDeps, \{[\s\S]*?openInBrowser: \(url\) => Linking\.openURL\(url\),/);
    expect(button).not.toMatch(/askForBrandPage/);
    expect(button.match(/Linking\.openURL/g)).toHaveLength(1);
    expect(button).not.toMatch(/WebView|WebBrowser/);
    expect(src("screens/ResultScreen.tsx")).not.toMatch(/askForBrandPage/);
    expect(src("screens/AgentScreen.tsx")).not.toMatch(/askForBrandPage/);
  });
});
