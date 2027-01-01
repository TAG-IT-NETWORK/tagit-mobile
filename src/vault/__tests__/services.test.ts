import { readFileSync } from "fs";
import { join } from "path";
import { TAP_LIVES_MS, type FreshTap } from "../../after-sale/fresh-tap";
import { ITEM_SERVICES_COPY, itemServicesView } from "../services";

const src = (path: string) => readFileSync(join(__dirname, "..", "..", path), "utf8");
const NOW = 1_800_000_000_000;
const tap = (over: Partial<FreshTap> = {}) =>
  ({ record: "70", picc: "p", cmac: "c", device: "d", name: null, at: NOW - 1000, pages: ["return", "warranty"], ...over }) as FreshTap;
const item = (stateCode: number, tokenId = "70") => ({ tokenId, stateCode });

describe("return, warranty, repair and shop on the item page", () => {
  it("show for the item this phone just tapped", () => {
    expect(itemServicesView(tap(), item(4), NOW)).toEqual({ kind: "ready", tap: tap() });
    expect(itemServicesView(tap(), item(3), NOW).kind).toBe("ready");
  });

  it("ask for a tap when there is none", () => {
    expect(itemServicesView(null, item(4), NOW)).toEqual({ kind: "tap-first" });
  });

  it("do not ask for a tap again right after one: no pages yet, or none offered", () => {
    expect(itemServicesView(tap({ pages: [] }), item(4), NOW)).toEqual({ kind: "tapped" });
    expect(itemServicesView(tap({ pages: [], at: NOW - TAP_LIVES_MS }), item(4), NOW).kind).toBe("tap-first");
    expect(itemServicesView(tap({ pages: [], record: "71" }), item(4), NOW).kind).toBe("tap-first");
  });

  it("stay away from an item its owner keeps private, tapped or not", () => {
    expect(itemServicesView(tap(), { ...item(4), restricted: true }, NOW)).toEqual({ kind: "hidden" });
    expect(itemServicesView(null, { ...item(4), restricted: true }, NOW)).toEqual({ kind: "hidden" });
    expect(src("screens/VaultDetailScreen.tsx")).toMatch(/<ItemServices [^>]*restricted=\{asset\.restricted\}/);
  });

  it("never show for a tap of another item or an old tap", () => {
    expect(itemServicesView(tap({ record: "71" }), item(4), NOW).kind).toBe("tap-first");
    expect(itemServicesView(tap({ record: null } as unknown as Partial<FreshTap>), item(4), NOW).kind).toBe("tap-first");
    expect(itemServicesView(tap({ at: NOW - TAP_LIVES_MS - 1 }), item(4), NOW).kind).toBe("tap-first");
  });

  it("stay away from an item that is not released or owned, tapped or not", () => {
    for (const code of [0, 1, 2, 5, 6, 99, -1]) {
      expect(itemServicesView(tap(), item(code), NOW)).toEqual({ kind: "hidden" });
      expect(itemServicesView(null, item(code), NOW)).toEqual({ kind: "hidden" });
    }
  });

  it("the page only shows the checked buttons: it reads no tag and asks the server nothing itself", () => {
    const page = src("components/ItemServices.tsx");
    expect(page).toMatch(/<BrandPages key=\{view\.tap\.cmac\} tap=\{view\.tap\} pages=\{view\.tap\.pages\} \/>/);
    expect(page).not.toMatch(/fetchBrandPages|askForBrandPage|startTap|checkTag|useVerify|Linking|fetch\(/);
  });

  it("use plain words and promise nothing for the brand", () => {
    for (const t of Object.values(ITEM_SERVICES_COPY)) {
      expect(t).not.toMatch(/\b(nfc|chip|token|wallet|blockchain|on-?chain|crypto|nft)\b/i);
      expect(t).not.toMatch(/\b(authentic|genuine|counterfeit|guarantee|refund)/i);
    }
  });
});
