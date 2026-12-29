import { brandAddress, MAX_ADDRESS } from "../link";

const LIST = ["brand.example"];

describe("an address this phone will open", () => {
  it.each([
    "https://brand.example/",
    "https://brand.example/returns?src=tag&tagit_ref=0123456789abcdef0123456789abcdef",
    "https://help.brand.example/start",
    "https://a.b.brand.example",
    "https://brand.example?x=1",
    "https://brand.example/to/evil.example/@x:1",
  ])("%s", (url) => {
    expect(brandAddress(url, LIST)).toBe(url);
  });
});

describe("an address this phone will not open", () => {
  it.each<[string, unknown]>([
    ["plain http", "http://brand.example/returns"],
    ["another site", "https://evil.example/returns"],
    ["a name that only ends the same", "https://notbrand.example/"],
    ["the brand's name put in front of another site", "https://brand.example.evil.example/"],
    ["a user name that looks like the brand", "https://brand.example@evil.example/"],
    ["a user name and password", "https://brand.example:x@evil.example/"],
    ["a port", "https://brand.example:8443/"],
    ["a backslash, which some browsers read as a slash", "https://evil.example\\@brand.example/"],
    ["a backslash later on", "https://brand.example/\\evil.example"],
    ["a space", "https://brand.example /"],
    ["a new line", "https://brand.example/\nhttps://evil.example"],
    ["a tab inside the name", "https://brand\t.example/"],
    ["letters that only look alike", "https://br\u0430nd.example/"],
    ["capitals in the scheme", "HTTPS://brand.example/"],
    ["capitals in the name: the server sends it in lower case", "https://BRAND.example/"],
    ["no name at all", "https:///brand.example"],
    ["one slash", "https:/brand.example/"],
    ["a number for a name", "https://127.0.0.1/"],
    ["localhost", "https://localhost/"],
    ["a script", "javascript:alert(1)//https://brand.example/"],
    ["another app", "tagit://brand.example/"],
    ["a trailing dot", "https://brand.example./"],
    ["too long", `https://brand.example/${"a".repeat(MAX_ADDRESS)}`],
    ["nothing", ""],
    ["not a text", { url: "https://brand.example/" }],
    ["undefined", undefined],
  ])("%s", (_what, url) => {
    expect(brandAddress(url, LIST)).toBeNull();
  });

  it.each<[string, unknown]>([
    ["no list", undefined],
    ["an empty list", []],
    ["a list that is not one", "brand.example"],
    ["a whole ending", ["example"]],
    ["an empty name", [""]],
    ["a pattern", ["*.example", ".*"]],
    ["things that are not names", [null, 7, {}]],
  ])("with %s, not even the right one", (_what, domains) => {
    expect(brandAddress("https://brand.example/", domains)).toBeNull();
  });
});
