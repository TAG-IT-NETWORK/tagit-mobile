import { fetchAssetDetail, fetchAssetHistory } from "../assets";

const answer = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body, headers: { get: () => null } }) as unknown as Response;

describe("an item's details and its history are asked for apart", () => {
  const calls: string[] = [];
  let body: unknown = {};
  let status = 200;
  const real = global.fetch;
  beforeEach(() => {
    calls.length = 0;
    status = 200;
    global.fetch = (async (url: string) => {
      calls.push(String(url));
      return answer(body, status);
    }) as unknown as typeof fetch;
  });
  afterAll(() => {
    global.fetch = real;
  });

  it("the details never ask for the slow history", async () => {
    body = { tokenId: "70", stateCode: 4, flags: 0, name: "Jeans" };
    expect((await fetchAssetDetail("70")).name).toBe("Jeans");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatch(/\/api\/v1\/assets\/70\?chainId=84532&view=lean$/);
  });

  it("the history comes from its own address", async () => {
    body = { tokenId: "70", provenance: [{ type: "AssetMinted" }] };
    expect(await fetchAssetHistory("70")).toEqual([{ type: "AssetMinted" }]);
    expect(calls[0]).toMatch(/\/api\/v1\/assets\/70\/provenance\?chainId=84532$/);
  });

  it("asks past kept copies after a change made here", async () => {
    await fetchAssetHistory("70", 1_800_000_000_000);
    expect(calls[0]).toMatch(/\/provenance\?chainId=84532&after=1800000000000$/);
  });

  it("the details do too", async () => {
    await fetchAssetDetail("70", 1_800_000_000_000);
    expect(calls[0]).toMatch(/\/assets\/70\?chainId=84532&view=lean&after=1800000000000$/);
  });

  it("is empty for an item its owner keeps private", async () => {
    body = { tokenId: "70", restricted: true };
    expect(await fetchAssetHistory("70")).toEqual([]);
  });

  it("says so when the server does not answer well", async () => {
    status = 500;
    body = { error: "down" };
    await expect(fetchAssetHistory("70")).rejects.toThrow("down");
    await expect(fetchAssetDetail("70")).rejects.toThrow("down");
  });
});
