import { checkedChoices, ownedChoices, timeAgo } from "../picker";
import type { ScanRecord } from "../../types/challenge";
import type { AssetSummary } from "../../vault/types";

const NOW = new Date("2026-12-04T12:00:00.000Z");
const line = (over: Partial<ScanRecord>): ScanRecord => ({
  id: Math.random().toString(36),
  timestamp: "2026-12-04T11:55:00.000Z",
  tokenId: 63,
  verified: true,
  lifecycleState: "CLAIMED",
  chainName: "Base Sepolia",
  elapsedMs: 500,
  headline: "Authentic",
  tone: "ok",
  productName: "Day Cream",
  sunData: null,
  ...over,
});
const owned = (tokenId: string, over: Partial<AssetSummary> = {}): AssetSummary => ({
  tokenId,
  owner: "0x0",
  stateCode: 4,
  lifecycleState: "CLAIMED",
  timestamp: 100,
  ...over,
});

describe("what the Ask tab offers", () => {
  it("offers the items just checked, newest first, each once", () => {
    const choices = checkedChoices(
      [
        line({ tokenId: 63, timestamp: "2026-12-04T11:59:30.000Z" }),
        line({ tokenId: 64, productName: "Night Cream", timestamp: "2026-12-04T10:00:00.000Z" }),
        line({ tokenId: 63, timestamp: "2026-12-03T10:00:00.000Z" }),
      ],
      NOW,
    );
    expect(choices.map((c) => [c.record, c.title, c.subtitle])).toEqual([
      ["63", "Day Cream", "Checked just now"],
      ["64", "Night Cream", "Checked 2 h ago"],
    ]);
  });

  it("never offers a check that showed no item name: a private item or a failed check", () => {
    const choices = checkedChoices(
      [
        line({ tokenId: 70, productName: null }),
        line({ tokenId: 0, productName: "Should not show", verified: false, tone: "bad" }),
        line({ tokenId: 71, productName: "   " }),
      ],
      NOW,
    );
    expect(choices).toEqual([]);
  });

  it("offers at most three checked items", () => {
    const many = [1, 2, 3, 4, 5].map((n) => line({ tokenId: n, productName: `Item ${n}` }));
    expect(checkedChoices(many, NOW)).toHaveLength(3);
  });

  it("offers owned items not already offered, newest change first", () => {
    const choices = ownedChoices(
      [owned("63"), owned("70", { name: "Bag", timestamp: 300 }), owned("71", { timestamp: 200 }), owned("bad")],
      new Set(["63"]),
    );
    expect(choices.map((c) => [c.record, c.title])).toEqual([
      ["70", "Bag"],
      ["71", "Item 71"],
    ]);
  });

  it("does not offer retired (recycled) items", () => {
    const choices = ownedChoices(
      [owned("70", { name: "Bag" }), owned("72", { name: "Old watch", stateCode: 6, lifecycleState: "RECYCLED" })],
      new Set(),
    );
    expect(choices.map((c) => c.record)).toEqual(["70"]);
  });
});

describe("timeAgo", () => {
  it("reads like a person would say it", () => {
    expect(timeAgo("2026-12-04T11:59:40.000Z", NOW)).toBe("just now");
    expect(timeAgo("2026-12-04T11:45:00.000Z", NOW)).toBe("15 min ago");
    expect(timeAgo("2026-12-04T07:00:00.000Z", NOW)).toBe("5 h ago");
    expect(timeAgo("2026-12-03T10:00:00.000Z", NOW)).toBe("yesterday");
    expect(timeAgo("2026-12-01T10:00:00.000Z", NOW)).toBe("3 days ago");
    expect(timeAgo("not a date", NOW)).toBe("earlier");
  });
});
