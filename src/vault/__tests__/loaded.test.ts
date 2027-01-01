import { readFileSync } from "fs";
import { join } from "path";
import { knownHeroUri, detailImageUri } from "../display";
import { SeenAnswers, knownItem } from "../loaded";
import type { AssetDetail, AssetSummary } from "../types";

const CDN = `https://media.tagit.network/i/${"a".repeat(64)}`;
const item = (tokenId: string, over: Partial<AssetSummary> = {}) =>
  ({ tokenId, owner: "0x1", stateCode: 4, lifecycleState: "CLAIMED", name: `Item ${tokenId}`, ...over }) as AssetSummary;

describe("what an item's page opens with", () => {
  it("finds the item in any saved list", () => {
    const lists = { "0xa": { assets: [item("1")] }, "0xb": { assets: [item("2"), item("3")] }, "0xc": undefined };
    expect(knownItem(lists, "3")?.tokenId).toBe("3");
    expect(knownItem(lists, "4")).toBeNull();
    expect(knownItem({}, "1")).toBeNull();
  });

  it("is the same object every time, so the page is not drawn again for nothing", () => {
    const lists = { "0xa": { assets: [item("1")] } };
    expect(knownItem(lists, "1")).toBe(knownItem(lists, "1"));
  });

  it("shows the very photo the details will show", () => {
    const known = item("1", { image: `${CDN}/lg.webp`, thumb: `${CDN}/sm.webp` });
    const detail = { ...known, flags: 0, media: [{ role: "hero", url: `${CDN}/lg.webp`, mime: "image/webp" }] } as unknown as AssetDetail;
    expect(knownHeroUri(known)).toBe(`${CDN}/lg.webp`);
    expect(knownHeroUri(known)).toBe(detailImageUri(detail));
    expect(knownHeroUri(item("1", { image: "https://example.test/a.png" }))).toBe("https://example.test/a.png");
    expect(knownHeroUri(item("1"))).toBeUndefined();
  });
});

describe("answers kept while the app runs", () => {
  const answered = (seen: SeenAnswers<string>, tokenId: string, answer: string, changedAt?: number) =>
    seen.keep(tokenId, answer, seen.ask(tokenId, changedAt).request);

  it("gives each item its own, and the latest one", () => {
    const seen = new SeenAnswers<string>();
    answered(seen, "1", "a");
    answered(seen, "2", "b");
    answered(seen, "1", "c");
    expect([seen.get("1"), seen.get("2"), seen.get("3")]).toEqual(["c", "b", null]);
  });

  it("lets the oldest go when there are many", () => {
    const seen = new SeenAnswers<string>(2);
    answered(seen, "1", "a");
    answered(seen, "2", "b");
    answered(seen, "1", "a");
    answered(seen, "3", "c");
    expect([seen.get("1"), seen.get("2"), seen.get("3")]).toEqual(["a", null, "c"]);
  });

  it("a slow old answer never takes the place of a newer one", () => {
    const seen = new SeenAnswers<string>();
    const slow = seen.ask("1").request;
    const quick = seen.ask("1").request;
    seen.keep("1", "new", quick);
    seen.keep("1", "old", slow);
    expect(seen.get("1")).toBe("new");
  });

  it("forgets what it kept from before a change, and asks past older copies from then on", () => {
    const seen = new SeenAnswers<string>();
    answered(seen, "1", "before");
    expect(seen.get("1", 500)).toBeNull();
    const asked = seen.ask("1", 500);
    expect(asked.after).toBe(500);
    expect(seen.get("1")).toBeNull();
    seen.keep("1", "after", asked.request);
    expect(seen.get("1", 500)).toBe("after");
    expect(seen.ask("1").after).toBe(500);
    expect(seen.ask("2").after).toBeUndefined();
  });
});

describe("the item page", () => {
  const page = readFileSync(join(__dirname, "..", "..", "screens", "VaultDetailScreen.tsx"), "utf8");

  it("decides who may do what from this visit's details and the chain, never from what was kept", () => {
    expect(page).toMatch(/const owner = onChain\?\.owner \?\? asset\?\.owner \?\? "";/);
    expect(page).toMatch(/const stateCode = onChain\?\.stateCode \?\? asset\?\.stateCode \?\? 0;/);
    expect(page).toMatch(/const canTransfer =\s*!!asset &&/);
    expect(page).toMatch(/\{asset \? \(\s*<OwnerActionsPanel/);
    expect(page).toMatch(/\{asset \? \(\s*<ItemServices/);
    expect(page).not.toMatch(/(known|seen|shown)\??\.(owner|restricted)/);
  });
});
