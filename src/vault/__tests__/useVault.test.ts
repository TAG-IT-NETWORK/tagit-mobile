/**
 * What the item page is given, visit by visit: the hooks themselves, with the
 * server's answers let through one at a time.
 */
import { createElement } from "react";
import { useAssetDetail, useAssetHistory } from "../useVault";

interface Tree {
  update: (element: unknown) => void;
  unmount: () => void;
}
// It comes without types.
const { act, create } = require("react-test-renderer") as {
  act: { (work: () => Promise<void>): Promise<void>; (work: () => void): void };
  create: (element: unknown) => Tree;
};
/** Lets a server answer through, and the page take it in. */
const mockSettle = (work: () => void) => act(async () => work());

jest.mock("react-native", () => ({ AppState: { currentState: "active", addEventListener: () => ({ remove() {} }) } }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
}));

interface Asked {
  tokenId: string;
  after: number | undefined;
  answer: (value: unknown) => Promise<void>;
  fail: () => Promise<void>;
}
const mockDetails: Asked[] = [];
const mockHistories: Asked[] = [];
jest.mock("../../services/assets", () => {
  const wait = (list: () => Asked[]) => (tokenId: string, after?: number) =>
    new Promise((resolve, reject) => {
      list().push({
        tokenId,
        after,
        answer: (value) => mockSettle(() => resolve(value)),
        fail: () => mockSettle(() => reject(new Error("down"))),
      });
    });
  return { fetchAssetDetail: wait(() => mockDetails), fetchAssetHistory: wait(() => mockHistories) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Page {
  detail: ReturnType<typeof useAssetDetail>;
  history: ReturnType<typeof useAssetHistory>;
  /** Every item's details the page was ever given, in order of drawing. */
  drawn: Array<{ tokenId: string; asset?: string; seen?: string }>;
  go: (tokenId: string, refresh?: number) => void;
  close: () => void;
}
function open(tokenId: string, refresh?: number): Page {
  const page = { drawn: [] } as unknown as Page;
  const Probe = (p: { tokenId: string; refresh?: number }) => {
    page.detail = useAssetDetail(p.tokenId, p.refresh);
    page.history = useAssetHistory(p.tokenId, p.refresh);
    page.drawn.push({ tokenId: p.tokenId, asset: page.detail.asset?.tokenId, seen: page.detail.seen?.tokenId });
    return null;
  };
  let tree: Tree;
  act(() => {
    tree = create(createElement(Probe, { tokenId, refresh }));
  });
  page.go = (t, r) => act(() => tree.update(createElement(Probe, { tokenId: t, refresh: r })));
  page.close = () => act(() => tree.unmount());
  return page;
}
const last = <T,>(list: T[]) => list[list.length - 1]!;
const made = [{ type: "AssetMinted" }];
const reported = [{ type: "AssetMinted" }, { type: "AssetFlagged" }];

beforeEach(() => {
  jest.spyOn(console, "error").mockImplementation(() => {});
});

it("gives the details as soon as they come, with the history still on its way", async () => {
  const page = open("1");
  expect(page.detail).toMatchObject({ asset: null, seen: null, loading: true });
  await last(mockDetails).answer({ tokenId: "1", stateCode: 4 });
  expect(page.detail).toMatchObject({ asset: { stateCode: 4 }, loading: false });
  expect(page.history).toMatchObject({ events: null, loading: true });
  await last(mockHistories).answer(made);
  expect(page.history).toMatchObject({ events: made, loading: false, failed: false });
  page.close();
});

it("opened again: shows the last answer at once, but decides nothing from it", async () => {
  const page = open("1");
  expect(page.detail).toMatchObject({ asset: null, seen: { stateCode: 4 }, loading: true });
  expect(page.history).toMatchObject({ events: made, loading: false });
  await last(mockDetails).answer({ tokenId: "1", stateCode: 3 });
  expect(page.detail).toMatchObject({ asset: { stateCode: 3 }, seen: { stateCode: 3 } });
  page.close();
});

it("after a change made here, nothing from before it is shown", async () => {
  const page = open("1", 1000);
  expect(page.drawn[0]).toEqual({ tokenId: "1", asset: undefined, seen: undefined });
  expect(page.history).toMatchObject({ events: null, loading: true });
  expect([last(mockDetails).after, last(mockHistories).after]).toEqual([1000, 1000]);
  await last(mockHistories).fail();
  expect(page.history).toMatchObject({ events: null, failed: true });
  act(() => page.history.retry());
  await last(mockHistories).answer(reported);
  expect(page.history).toMatchObject({ events: reported, failed: false });
  page.close();
});

it("opened again later, it still asks past copies from before that change", async () => {
  const page = open("1");
  expect([last(mockDetails).after, last(mockHistories).after]).toEqual([1000, 1000]);
  expect(page.history.events).toEqual(reported);
  page.close();
});

it("going from one item to another on the same page never mixes the two", async () => {
  const page = open("7");
  await last(mockDetails).answer({ tokenId: "7" });
  const slow = last(mockHistories);
  page.go("8");
  await slow.answer(made);
  expect(page.history).toMatchObject({ events: null, loading: true });
  await last(mockDetails).answer({ tokenId: "8" });
  page.go("7");
  for (const d of page.drawn) {
    expect([d.tokenId, undefined]).toContain(d.asset);
    expect([d.tokenId, undefined]).toContain(d.seen);
  }
  // Left before its history came: it was kept all the same.
  expect(page.history.events).toEqual(made);
  page.close();
});

it("says so when the details do not come, and asks again on request", async () => {
  const page = open("9");
  await last(mockDetails).fail();
  expect(page.detail).toMatchObject({ asset: null, seen: null, loading: false, error: "down" });
  act(() => page.detail.retry());
  expect(page.detail).toMatchObject({ loading: true, error: null });
  await last(mockDetails).answer({ tokenId: "9" });
  expect(page.detail).toMatchObject({ asset: { tokenId: "9" }, error: null });
  page.close();
});
