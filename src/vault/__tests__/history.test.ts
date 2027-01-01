import { historyLines } from "../history";
import type { ProvenanceEvent } from "../types";

const at = (type: string, txHash: string, data: Record<string, unknown>, timestamp?: number) =>
  ({ type, label: "raw words from the record", blockNumber: 1, txHash, timestamp, data }) as unknown as ProvenanceEvent;
const state = (txHash: string, from: number, to: number, timestamp?: number) => at("StateChanged", txHash, { from, to }, timestamp);

describe("an item's history in plain words", () => {
  const sold = [
    at("AssetMinted", "0xa", { from: "0x0", to: "0x1" }, 10),
    state("0xa", 0, 1, 10),
    state("0xb", 1, 2, 20),
    at("TagBound", "0xb", { tagHash: "0x7c" }, 20),
    state("0xc", 2, 3, 30),
    at("Transfer", "0xd", { from: "0x1", to: "0x2" }, 40),
    state("0xd", 3, 4, 40),
  ];

  it("shows one line per step, oldest first", () => {
    expect(historyLines(sold).map((l) => l.text)).toEqual(["Registered", "Tag attached", "Released for sale", "Owned"]);
    expect(historyLines(sold).map((l) => l.timestamp)).toEqual([10, 20, 30, 40]);
  });

  it("says when a report was made and when it was cleared", () => {
    const lines = historyLines([...sold, state("0xe", 4, 5), state("0xf", 5, 4), state("0x10", 4, 6)]);
    expect(lines.slice(4).map((l) => l.text)).toEqual(["Reported", "Report cleared", "Retired"]);
  });

  it("says a report was cleared whatever state the item went back to", () => {
    const text = (...e: ProvenanceEvent[]) => historyLines(e).map((l) => l.text);
    expect(text(state("0xa", 3, 5), state("0xb", 5, 3))).toEqual(["Reported", "Report cleared"]);
    expect(text(state("0xa", 2, 5), state("0xb", 5, 2))).toEqual(["Reported", "Report cleared"]);
    expect(text(state("0xa", 5, 6))).toEqual(["Retired"]);
  });

  it("keeps the new owner when a report is cleared to someone else", () => {
    const back = [at("Transfer", "0xe", { from: "0x1", to: "0x2" }), state("0xe", 5, 4)];
    expect(historyLines(back).map((l) => l.text)).toEqual(["Given to a new owner", "Report cleared"]);
  });

  it("keeps a step that has no state of its own", () => {
    expect(historyLines([at("Transfer", "0xg", {})]).map((l) => l.text)).toEqual(["Given to a new owner"]);
    expect(historyLines([at("AssetMinted", "0xh", {}), at("TagBound", "0xi", {})]).map((l) => l.text)).toEqual(["Registered", "Tag attached"]);
  });

  it("never drops an event it cannot name, and never shows the record's own words", () => {
    const lines = historyLines([at("Lifecycle", "0xj", {}), state("0xk", 4, 99), at("StateChanged", "0xl", {})]);
    expect(lines.map((l) => l.text)).toEqual(["Record updated", "Record updated", "Record updated"]);
  });

  it("does not join events that have no transaction", () => {
    expect(historyLines([state("", 0, 1), at("Transfer", "", {})])).toHaveLength(2);
  });

  it("gives every line its own key", () => {
    const keys = historyLines([...sold, ...sold]).map((l) => l.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("is empty for an item with no history", () => {
    expect(historyLines([])).toEqual([]);
  });
});
