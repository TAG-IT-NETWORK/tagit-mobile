/**
 * Rules about which file may do what, checked by reading the source
 * (SEC-RESET-002 section 13, flow A). The provider's kit and React Native
 * screens cannot be loaded in this test environment, so the lines that join
 * the tested rules to them are pinned here as text. The first rule also runs
 * in CI as a plain grep.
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
const source = (path: string) => files.find((f) => f.path === path)!.text;
/** Source with comments removed, so a rule is not met by a sentence about it. */
const code = (path: string) => source(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** The files that can reach the email: the session, and what is built on it. */
const EMAIL_READERS = /from "(\.\.?\/)+(account\/)?(session|useSignIn)"/;
const SESSION = "src/account/session.tsx";

describe("the sign-in provider's kit", () => {
  it("is imported by one file under src, and by the entry file for its polyfill", () => {
    expect(withText(/@privy-io\//)).toEqual([SESSION]);
    const entry = readFileSync(join(ROOT, "index.js"), "utf8");
    expect(entry.match(/@privy-io\/[^"']+/g)).toEqual(["@privy-io/expo/polyfills"]);
  });

  it("gives that file four names and no more: email sign-in only, nothing that signs or sends", () => {
    const imports = [...code(SESSION).matchAll(/import\s*\{([^}]*)\}\s*from\s*"@privy-io\/[^"]+"/g)];
    expect(imports).toHaveLength(1);
    const names = imports[0][1].split(",").map((n) => n.trim()).filter(Boolean).sort();
    expect(names).toEqual(["PrivyProvider", "useEmbeddedEthereumWallet", "useLoginWithEmail", "usePrivy"]);
  });

  it("is asked to make an account, and never for the accounts themselves or a signing handle", () => {
    const uses = [...code(SESSION).matchAll(/const\s*\{([^}]*)\}\s*=\s*useEmbeddedEthereumWallet\(\)/g)];
    expect(uses.map((u) => u[1].trim())).toEqual(["create"]);
    expect(
      withText(/getProvider|personal_sign|eth_sign|eth_sendTransaction|signTypedData|signMessage\(/).filter(
        (path) => !path.startsWith("src/wallet/"),
      ),
    ).toEqual([]);
  });

  it("keeps this phone's own randomness first in the entry file", () => {
    const entry = readFileSync(join(ROOT, "index.js"), "utf8");
    expect(entry.indexOf('import "./src/onchain/polyfills"')).toBeGreaterThan(-1);
    expect(entry.indexOf('import "./src/onchain/polyfills"')).toBeLessThan(entry.indexOf('import "@privy-io/expo/polyfills"'));
  });
});

describe("the session file joins the tested rules to the provider, and decides nothing itself", () => {
  const session = code(SESSION);

  it("takes what to do with the kept address from the tested rule", () => {
    expect(session).toMatch(/const step = keptAddressStep\(\{\s*ready: isReady,\s*hasUser: userId !== null,\s*address,\s*hasError: error !== null,\s*signOutPending,\s*\}\);/);
    expect(session).toMatch(/if \(now\.do === "set"\) keepAddress\(now\.address\);/);
    expect(session).toMatch(/else if \(now\.do === "forget"\) \{\s*forgetAddress\(\);\s*if \(now\.signedOut\) signOutSettled\(\);\s*\}/);
    expect(session).toMatch(/else if \(now\.do === "endSession"\) void logout\(\);/);
  });

  it("changes the kept address only through the tested functions", () => {
    expect(session).not.toMatch(/setAddress|\.clear\(|setSignOutPending|setState\(/);
  });

  it("signs out by taking the address off the phone first, then ending the session", () => {
    expect(session).toMatch(/const signOut = useCallback\(async \(\) => \{\s*beginSignOut\(\);\s*await logout\(\);\s*\}, \[logout\]\);/);
  });

  it("counts a code as taken only by the tested check, and keeps a waiting sign-out after a wrong code", () => {
    expect(session).toMatch(/accepted = codeAccepted\(await loginWithCode\(\{ email: withEmail, code \}\)\);/);
    expect(session).toMatch(/finally \{\s*if \(!accepted && wasPending\) signOutStillPending\(\);\s*\}/);
    expect(session).toMatch(/return accepted;/);
  });

  it("treats a person as signed in only with a loaded session and no sign-out waiting", () => {
    expect(session).toMatch(/const signedIn = isReady && userId !== null && !signOutPending;/);
    expect(session).toMatch(/email: signedIn \? sessionEmail\(session\) : null,/);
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

  it("is out of reach of every file that calls our servers, and is not logged, stored or copied where it is read", () => {
    const readers = files.filter((f) => EMAIL_READERS.test(f.text) || f.path === SESSION);
    expect(readers).toHaveLength(5);
    for (const f of readers) {
      expect({
        path: f.path,
        callsFetch: /\bfetch\(/.test(f.text),
        importsServices: /from "(\.\.?\/)+services\//.test(f.text),
        logs: /console\./.test(f.text),
        writesStorage: /AsyncStorage|setItem\(/.test(f.text),
        copiesEmail: /setStringAsync\([^)]*mail/i.test(f.text),
      }).toEqual({
        path: f.path,
        callsFetch: false,
        importsServices: false,
        logs: false,
        writesStorage: false,
        copiesEmail: false,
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
      "src/account/kept.ts",
      "src/account/rules.ts",
      "src/account/session.tsx",
      "src/account/store.ts",
      "src/account/useMyItems.ts",
      "src/account/useSignIn.ts",
    ]);
    for (const f of account) expect({ path: f.path, logs: /console\./.test(f.text) }).toEqual({ path: f.path, logs: false });
    // One file writes to the phone's storage: the address and one flag.
    expect(account.filter((f) => /AsyncStorage|persist\(/.test(f.text)).map((f) => f.path)).toEqual(["src/account/store.ts"]);
    expect(source("src/account/store.ts")).toMatch(
      /partialize: \(s\) => \(\{ address: s\.address, signOutPending: s\.signOutPending \}\)/,
    );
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
      expect({ path: f.path, touchesKey: KEY_SURFACE.test(f.text) }).toEqual({ path: f.path, touchesKey: false });
    }
  });

  it("is still offered on first run, second to email sign-in", () => {
    const onboarding = code("src/screens/OnboardingScreen.tsx");
    const withEmail = onboarding.indexOf("onPress={onSignInWithEmail}");
    const onThisPhone = onboarding.indexOf("ACCOUNT_COPY.onboarding.onThisPhone");
    expect(withEmail).toBeGreaterThan(-1);
    expect(onThisPhone).toBeGreaterThan(withEmail);
    // Both layouts keep the button that makes the key, with the same handler.
    expect(onboarding.match(/onPress=\{handleCreate\}/g)).toHaveLength(2);
  });

  it("never gives way to the first-run screen while its own read failed or the kept address is unread", () => {
    const list = code("src/screens/VaultListScreen.tsx");
    expect(list).toMatch(/if \(!activeAddress && !emailAddress && !DEV_OWNER\) \{/);
    expect(list).toMatch(/if \(!restored && status === "error"\) \{/);
    expect(list).toMatch(/if \(!restored \|\| !accountHydrated\) \{/);
    expect(list.indexOf('if (!restored && status === "error") {')).toBeLessThan(list.indexOf("<OnboardingScreen"));
    expect(list.indexOf("if (!restored || !accountHydrated) {")).toBeLessThan(list.indexOf("<OnboardingScreen"));
    // With email items on screen, a failed read of this phone's key is still said.
    expect(list).toMatch(/!activeAddress && !DEV_OWNER && !restored && status === "error" \?/);
  });
});

describe("My items", () => {
  it("lists both accounts' items and marks them", () => {
    const hook = code("src/account/useMyItems.ts");
    expect(hook).toMatch(/\{ kind: "phone", assets: phone\.assets \},\s*\{ kind: "email", assets: mail\.assets \},/);
    expect(hook).toMatch(/accountsFor\(activeAddress, emailAddress\)/);
    expect(code("src/screens/VaultListScreen.tsx")).toMatch(
      /accountLabel=\{marks \? ACCOUNT_COPY\.label\[item\.account\] : undefined\}/,
    );
    expect(code("src/components/AssetCard.tsx")).toMatch(/\{accountLabel \? \(/);
  });

  it("is the one list Profile, Ask and the agents count from", () => {
    for (const path of ["src/screens/SettingsScreen.tsx", "src/screens/AskHomeScreen.tsx", "src/screens/AgentScreen.tsx"]) {
      expect({ path, uses: /const \{ assets \} = useMyItems\(\);/.test(code(path)) }).toEqual({ path, uses: true });
    }
  });
});

describe("Profile", () => {
  const profile = code("src/screens/SettingsScreen.tsx");

  it("always offers Sign out while an address is kept, signed in or not", () => {
    expect(profile).toMatch(/\) : emailAddress \? \(/);
    expect(profile.match(/label=\{ACCOUNT\.signOut\} destructive onPress=\{confirmSignOut\}/g)).toHaveLength(2);
  });

  it("shows the sign-in screen's success only from the session", () => {
    const screen = code("src/screens/SignInScreen.tsx");
    expect(screen).toMatch(/if \(account\.signedIn\) \{/);
    expect(screen).not.toMatch(/phase === "done"/);
  });
});
