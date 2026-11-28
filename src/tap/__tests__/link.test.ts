import { createTapLinkGate, parseTapLink, TAP_LINK_HOSTS } from "../link";
import appConfig from "../../../app.json";

const PICC = "83FC71C1CD9F31A80D8B6FB26CB571CC";
const CMAC = "72DAD10B23CD1E31";
const SUN = `https://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`;
const GS1 = `https://verify.tagit.network/01/09506000134352/21/SN-0001?picc=${PICC}&cmac=${CMAC}`;

describe("a tap link that opened the app", () => {
  it("reads the two forms a tag writes", () => {
    expect(parseTapLink(SUN)).toEqual({
      uid: "", picc: PICC, ctr: "", cmac: CMAC, tokenId: 0, rawUrl: SUN, format: "encrypted",
    });
    expect(parseTapLink(GS1)).toMatchObject({ picc: PICC, cmac: CMAC, format: "encrypted", rawUrl: GS1 });
  });

  it("takes either letter case and gives one form back", () => {
    const lower = `https://VERIFY.tagit.network/sun?cmac=${CMAC.toLowerCase()}&picc=${PICC.toLowerCase()}`;
    expect(parseTapLink(lower)).toMatchObject({ picc: PICC, cmac: CMAC, rawUrl: SUN });
  });

  it.each([
    ["another host", `https://evil.example/sun?picc=${PICC}&cmac=${CMAC}`],
    ["a look-alike host", `https://verify.tagit.network.evil.example/sun?picc=${PICC}&cmac=${CMAC}`],
    ["a host that only ends like ours", `https://notverify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`],
    ["our host as a user name", `https://verify.tagit.network@evil.example/sun?picc=${PICC}&cmac=${CMAC}`],
    ["a user name on our host", `https://user:pw@verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`],
    ["a port", `https://verify.tagit.network:8443/sun?picc=${PICC}&cmac=${CMAC}`],
    ["plain http", `http://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`],
    ["the app's own scheme", `oracular://sun?picc=${PICC}&cmac=${CMAC}`],
    ["a script address", `javascript:alert(1)//verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`],
    ["another sister site", `https://pro.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`],
    ["the record page", `https://verify.tagit.network/asset/63?picc=${PICC}&cmac=${CMAC}`],
    ["the checkout", `https://verify.tagit.network/api/buy?picc=${PICC}&cmac=${CMAC}`],
    ["a path under /sun", `https://verify.tagit.network/sun/x?picc=${PICC}&cmac=${CMAC}`],
    ["a path that climbs out", `https://verify.tagit.network/sun/../asset/63?picc=${PICC}&cmac=${CMAC}`],
    ["an encoded climb", `https://verify.tagit.network/01/%2e%2e/asset?picc=${PICC}&cmac=${CMAC}`],
    ["a /01 path with no serial", `https://verify.tagit.network/01/09506000134352?picc=${PICC}&cmac=${CMAC}`],
    ["a /01 path with a made-up shape", `https://verify.tagit.network/01/abc/21/x?picc=${PICC}&cmac=${CMAC}`],
    ["no values", "https://verify.tagit.network/sun"],
    ["only one value", `https://verify.tagit.network/sun?picc=${PICC}`],
    ["a short code", `https://verify.tagit.network/sun?picc=${PICC}&cmac=72DAD10B`],
    ["a long code", `https://verify.tagit.network/sun?picc=${PICC}00&cmac=${CMAC}`],
    ["a code that is not hex", `https://verify.tagit.network/sun?picc=${"Z".repeat(32)}&cmac=${CMAC}`],
    ["a value given twice", `https://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}&cmac=${CMAC}`],
    ["an extra value", `https://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}&next=/api/buy`],
    ["an action smuggled in", `https://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}&action=transfer&to=0xabc`],
    ["a fragment", `${SUN}#buy`],
    ["a space", `https://verify.tagit.network/sun?picc=${PICC}&cmac=${CMAC} `],
    ["a line break", `${SUN}\nhttps://evil.example`],
    ["a back-slash", `https://verify.tagit.network\\@evil.example/sun?picc=${PICC}&cmac=${CMAC}`],
    ["an endless address", `${SUN}&x=${"a".repeat(600)}`],
    ["nothing", ""],
  ])("ignores %s", (_name, url) => {
    expect(parseTapLink(url)).toBeNull();
  });

  it("ignores hidden and non-Latin characters in the address", () => {
    const zeroWidth = String.fromCharCode(0x200b);
    const cyrillicE = String.fromCharCode(0x0435);
    expect(parseTapLink(`https://verify.tagit.network/sun?picc=${PICC}${zeroWidth}&cmac=${CMAC}`)).toBeNull();
    expect(parseTapLink(`https://v${cyrillicE}rify.tagit.network/sun?picc=${PICC}&cmac=${CMAC}`)).toBeNull();
  });

  it("ignores anything that is not text, without throwing", () => {
    for (const junk of [null, undefined, 5, {}, [], [SUN], { url: SUN }]) {
      expect(() => parseTapLink(junk)).not.toThrow();
      expect(parseTapLink(junk)).toBeNull();
    }
  });

  it("gives back only what a check needs: nothing from the address is carried along", () => {
    const sun = parseTapLink(SUN)!;
    expect(Object.keys(sun).sort()).toEqual(["cmac", "ctr", "format", "picc", "rawUrl", "tokenId", "uid"]);
    expect(sun.tokenId).toBe(0);
  });
});

describe("each tap link starts one check", () => {
  it("the same address handed over twice is handled once", () => {
    const gate = createTapLinkGate();
    expect(gate(SUN)).not.toBeNull();
    expect(gate(SUN)).toBeNull();
    expect(gate(SUN.toLowerCase().replace("https://verify", "https://VERIFY"))).toBeNull();
  });

  it("a new tap after it is handled", () => {
    const gate = createTapLinkGate();
    const next = SUN.replace(CMAC, "0011223344556677");
    expect(gate(SUN)).not.toBeNull();
    expect(gate(next)).toMatchObject({ cmac: "0011223344556677" });
    // And the first one again after that is a different tap as far as the gate knows.
    expect(gate(SUN)).not.toBeNull();
  });

  it("an address that is not a tap link does not use the gate up", () => {
    const gate = createTapLinkGate();
    expect(gate("https://evil.example/sun")).toBeNull();
    expect(gate(SUN)).not.toBeNull();
  });

  it("two gates do not share what they have seen", () => {
    expect(createTapLinkGate()(SUN)).not.toBeNull();
    expect(createTapLinkGate()(SUN)).not.toBeNull();
  });
});

describe("the app's configuration matches the code", () => {
  const expo = appConfig.expo as {
    ios: { bundleIdentifier: string; associatedDomains?: string[] };
    android: { package: string; intentFilters?: Array<{ action: string; autoVerify?: boolean; category?: string[]; data: Array<{ scheme: string; host: string; path?: string; pathPrefix?: string }> }> };
  };

  it("iPhone: the app is associated with exactly the tap-link hosts", () => {
    expect(expo.ios.associatedDomains).toEqual(TAP_LINK_HOSTS.map((host) => `applinks:${host}`));
  });

  it("Android: one verified filter for https on the tap-link hosts: /sun exactly, and what is under /01/", () => {
    const filters = expo.android.intentFilters ?? [];
    expect(filters).toHaveLength(1);
    const filter = filters[0]!;
    expect(filter.action).toBe("VIEW");
    expect(filter.autoVerify).toBe(true);
    expect(filter.category?.slice().sort()).toEqual(["BROWSABLE", "DEFAULT"]);
    expect(filter.data).toEqual(
      TAP_LINK_HOSTS.flatMap((host) => [
        // Exact: "/sunny" or "/sun/x" must stay in the browser.
        { scheme: "https", host, path: "/sun" },
        { scheme: "https", host, pathPrefix: "/01/" },
      ]),
    );
  });

  it("the bundle id and the package name are unchanged", () => {
    expect(expo.ios.bundleIdentifier).toBe("network.tagit.oracular");
    expect(expo.android.package).toBe("network.tagit.oracular");
  });
});
