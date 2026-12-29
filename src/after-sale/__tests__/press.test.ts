import { pressBrandPage } from "../press";
import { BRAND_PAGE_COPY, problemText } from "../copy";
import type { AfterSaleDeps, RawTap } from "../api";

const TAP: RawTap = { record: "65", picc: "AA", cmac: "BB", device: "a".repeat(64) };
const URL = "https://brand.example/returns?tagit_ref=00";
const deps = (status: number, body: unknown): AfterSaleDeps => ({
  apiUrl: "https://api.test",
  appHeaders: {},
  fetch: (async () => ({ status, json: async () => body })) as unknown as typeof fetch,
});
const GO = deps(200, { url: URL, domains: ["brand.example"] });
const screen = (here = true) => ({
  stillHere: jest.fn(() => here),
  openInBrowser: jest.fn(async (_url: string) => undefined as unknown),
});

describe("a press of a brand button", () => {
  it("opens the brand's address, once, and says nothing", async () => {
    const s = screen();
    expect(await pressBrandPage(TAP, "return", GO, s)).toBeNull();
    expect(s.openInBrowser.mock.calls).toEqual([[URL]]);
  });

  it("opens nothing for someone who has left the screen", async () => {
    const s = screen(false);
    expect(await pressBrandPage(TAP, "return", GO, s)).toBeNull();
    expect(s.openInBrowser).not.toHaveBeenCalled();
  });

  it("opens nothing on a refusal, and says what to do", async () => {
    const s = screen();
    expect(await pressBrandPage(TAP, "return", deps(409, { error: "TAP_WINDOW_CLOSED" }), s)).toBe(problemText("tap-again"));
    expect(s.openInBrowser).not.toHaveBeenCalled();
  });

  it("opens nothing for an address off the brand's list", async () => {
    const s = screen();
    const off = deps(200, { url: "https://evil.example/", domains: ["brand.example"] });
    expect(await pressBrandPage(TAP, "return", off, s)).toBe(BRAND_PAGE_COPY.later);
    expect(s.openInBrowser).not.toHaveBeenCalled();
  });

  it("says so when the phone cannot open it", async () => {
    const s = screen();
    s.openInBrowser.mockRejectedValue(new Error("no browser"));
    expect(await pressBrandPage(TAP, "return", GO, s)).toBe(BRAND_PAGE_COPY.later);
  });
});
