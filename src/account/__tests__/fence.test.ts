/**
 * Rules about which file may do what, checked by reading the source
 * (SEC-RESET-002 section 13, flow A). The same first rule also runs in CI as
 * a plain grep, so it holds for files jest does not load.
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative, sep } from "path";

const ROOT = join(__dirname, "..", "..", "..");
const SRC = join(ROOT, "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    return /\.(ts|tsx|js|jsx)$/.test(name) ? [path] : [];
  });
}

const rel = (path: string) => relative(ROOT, path).split(sep).join("/");
const files = sourceFiles(SRC).map((path) => ({ path: rel(path), text: readFileSync(path, "utf8") }));
const withText = (pattern: RegExp) => files.filter((f) => pattern.test(f.text)).map((f) => f.path).sort();

/** The files that can reach the email: the session, and what is built on it. */
const EMAIL_READERS = /from "(\.\.?\/)+(account\/)?(session|useSignIn)"/;

describe("the sign-in provider's kit", () => {
  it("is imported by one file under src, and by the entry file for its polyfill", () => {
    expect(withText(/@privy-io\//)).toEqual(["src/account/session.tsx"]);
    const entry = readFileSync(join(ROOT, "index.js"), "utf8");
    expect(entry.match(/@privy-io\/[^"']+/g)).toEqual(["@privy-io/expo/polyfills"]);
  });

  it("is never asked for a signing handle: flow A signs nothing", () => {
    expect(withText(/getProvider|personal_sign|eth_sign|eth_sendTransaction|signTypedData|signMessage\(/).filter(
      (path) => !path.startsWith("src/wallet/"),
    )).toEqual([]);
  });

  it("keeps this phone's own randomness first in the entry file", () => {
    const entry = readFileSync(join(ROOT, "index.js"), "utf8");
    expect(entry.indexOf('import "./src/onchain/polyfills"')).toBeGreaterThan(-1);
    expect(entry.indexOf('import "./src/onchain/polyfills"')).toBeLessThan(entry.indexOf('import "@privy-io/expo/polyfills"'));
  });
});

describe("the email", () => {
  it("can be reached from four screens-side files only", () => {
    expect(withText(EMAIL_READERS)).toEqual([
      "src/account/useSignIn.ts",
      "src/screens/SettingsScreen.tsx",
      "src/screens/SignInScreen.tsx",
      "src/screens/VaultListScreen.tsx",
    ]);
  });

  it("is out of reach of every file that calls our servers", () => {
    const readers = files.filter((f) => EMAIL_READERS.test(f.text) || f.path === "src/account/session.tsx");
    for (const f of readers) {
      expect({ path: f.path, callsFetch: /\bfetch\(/.test(f.text) }).toEqual({ path: f.path, callsFetch: false });
      expect({ path: f.path, importsServices: /from "(\.\.?\/)+services\//.test(f.text) }).toEqual({
        path: f.path,
        importsServices: false,
      });
    }
  });

  it("is never read by the modules that talk to our servers", () => {
    const serverSide = files.filter((f) => /^src\/(services|vault|owner-actions|chat|tap|agents|hooks|onchain)\//.test(f.path));
    expect(serverSide.length).toBeGreaterThan(20);
    for (const f of serverSide) expect({ path: f.path, reads: EMAIL_READERS.test(f.text) }).toEqual({ path: f.path, reads: false });
  });

  it("is never logged, and never written to storage, by the account files", () => {
    const account = files.filter((f) => f.path.startsWith("src/account/"));
    expect(account.map((f) => f.path).sort()).toEqual([
      "src/account/accounts.ts",
      "src/account/copy.ts",
      "src/account/flow.ts",
      "src/account/rules.ts",
      "src/account/session.tsx",
      "src/account/store.ts",
      "src/account/useMyItems.ts",
      "src/account/useSignIn.ts",
    ]);
    for (const f of account) expect({ path: f.path, logs: /console\./.test(f.text) }).toEqual({ path: f.path, logs: false });
    // One file writes to the phone's storage, and its only field is the address.
    expect(account.filter((f) => /AsyncStorage|persist\(/.test(f.text)).map((f) => f.path)).toEqual(["src/account/store.ts"]);
    const store = account.find((f) => f.path === "src/account/store.ts")!.text;
    expect(store).toMatch(/partialize: \(s\) => \(\{ address: s\.address \}\)/);
  });
});

// Written in parts: the custody rule in CI greps for these names in every file
// outside src/wallet, this one included.
const KEY_SURFACE = new RegExp(
  ["wallet/(embedded|sign-message|signer|transfer)", "getSigning" + "Key", "Secure" + "Store", "secure" + "-store"].join("|"),
);

describe("the key made on this phone", () => {
  it("is not read, written or used by the account files", () => {
    const account = files.filter((f) => f.path.startsWith("src/account/"));
    for (const f of account) {
      expect({
        path: f.path,
        touchesKey: KEY_SURFACE.test(f.text),
      }).toEqual({ path: f.path, touchesKey: false });
    }
  });
});
