/**
 * Rules about which file may do what, checked by reading the source
 * (SEC-RESET-002 section 13, flows A and B). The provider's kit and React
 * Native screens cannot be loaded in this test environment, so the lines that
 * join the tested rules to them are pinned here as text. The import rules
 * also run in CI as plain greps.
 */
import { readFileSync, readdirSync, statSync } from "fs";
import { join, relative, sep } from "path";

const ROOT = join(__dirname, "..", "..", "..");
const SRC = join(ROOT, "src");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : sourceFiles(path);
    // Every extension the bundler takes, so a rule cannot be stepped round with an odd one.
    return /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(name) ? [path] : [];
  });
}

const rel = (path: string) => relative(ROOT, path).split(sep).join("/");
const files = sourceFiles(SRC).map((path) => ({ path: rel(path), text: readFileSync(path, "utf8") }));
const withText = (pattern: RegExp) => files.filter((f) => pattern.test(f.text)).map((f) => f.path).sort();
const source = (path: string) => files.find((f) => f.path === path)!.text;
/** Source with comments removed, so a rule is not met by a sentence about it. */
const code = (path: string) => source(path).replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Files whose code (comments left out) matches. */
const withCode = (pattern: RegExp) => files.filter((f) => pattern.test(code(f.path))).map((f) => f.path).sort();
const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;

/** The files that can reach the email: the session, and what is built on it. */
const EMAIL_READERS = /from "(\.\.?\/)+(account\/)?(session|useSignIn)"/;
const SESSION = "src/account/session.tsx";

describe("the sign-in provider's kit", () => {
  it("is imported by one file, and not by the entry file", () => {
    expect(withText(/@privy-io\//)).toEqual([SESSION]);
    expect(readFileSync(join(ROOT, "index.js"), "utf8")).not.toMatch(/@privy-io\//);
  });

  it("gives that file four names and no more: email sign-in only, nothing that signs or sends", () => {
    const imports = [...code(SESSION).matchAll(/import\s*\{([^}]*)\}\s*from\s*"@privy-io\/[^"]+"/g)];
    expect(imports).toHaveLength(1);
    const names = imports[0][1].split(",").map((n) => n.trim()).filter(Boolean).sort();
    expect(names).toEqual(["PrivyProvider", "useEmbeddedEthereumWallet", "useLoginWithEmail", "usePrivy"]);
  });

  it("is asked for two things: to make an account, and for the accounts it lists", () => {
    const uses = [...code(SESSION).matchAll(/const\s*\{([^}]*)\}\s*=\s*useEmbeddedEthereumWallet\(\)/g)];
    expect(uses.map((u) => u[1].trim())).toEqual(["create, wallets"]);
    // The list goes to one place: the tested rule that picks the signed-in person's own.
    expect(count(code(SESSION), /\bwallets\b/g)).toBe(2);
    expect(code(SESSION)).toMatch(/const wallet = signingWallet\(signedIn, address, wallets\);/);
  });

  it("keeps this phone's own randomness first in the entry file", () => {
    const imports = [...readFileSync(join(ROOT, "index.js"), "utf8").matchAll(/^import\s+(?:[^"']*from\s+)?["']([^"']+)["'];/gm)].map(
      (m) => m[1],
    );
    expect(imports).toEqual(["./src/onchain/polyfills", "@ethersproject/shims", "expo", "./App"]);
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
      "src/account/signing.ts",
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

// ---------------------------------------------------------------------------
// Flow B: owner actions signed by the email account.
// ---------------------------------------------------------------------------

const SIGNING = "src/account/signing.ts";
const KEPT = "src/account/kept.ts";
const DOOR = "src/wallet/sign-message.ts";
const UNLOCK = "src/wallet/unlock.ts";
const HOOKS = "src/owner-actions/hooks.ts";
const RUN = "src/owner-actions/run.ts";

/** Every way this app or the provider's kit could be asked to sign or send. */
const SIGNING_CALLS =
  /getProvider|personal_sign|eth_sign|eth_send|signTypedData|secp256k1_sign|signTransaction|sendTransaction|signMessage/;

/** Where each of the given lines starts in `text`, and how often each occurs. */
function places(text: string, lines: string[]) {
  return lines.map((line) => ({ line, at: text.indexOf(line), times: text.split(line).length - 1 }));
}

describe("signing with the email account: the provider's side", () => {
  const session = code(SESSION);

  it("is asked to sign in one file only", () => {
    // src/wallet signs with the key made on this phone, and is left out here.
    expect(withText(SIGNING_CALLS).filter((path) => !path.startsWith("src/wallet/"))).toEqual([SESSION]);
  });

  it("is asked once, in one form, for the signed-in person's own account", () => {
    expect(count(session, /getProvider/g)).toBe(1);
    expect(count(session, /\.request\(/g)).toBe(1);
    expect(count(session, /method:/g)).toBe(1);
    expect(count(session, /personal_sign/g)).toBe(1);
    expect(session).not.toMatch(/eth_|signTypedData|secp256k1|signTransaction|sendTransaction|signMessage|switchChain|wallet_/);
    expect(session).toMatch(
      /const wallet = signingWallet\(signedIn, address, wallets\);\s*useEffect\(\(\) => \{\s*if \(wallet === null\) return;\s*return offerEmailSigner\(wallet\.address, async \(text\) =>\s*\(await wallet\.getProvider\(\)\)\.request\(\{ method: "personal_sign", params: \[text, wallet\.address\] \}\),\s*\);\s*\}, \[wallet\]\);/,
    );
  });

  it("hands the handle to one module, and takes it back when the person is no longer signed in", () => {
    expect(withCode(/\bofferEmailSigner\b/)).toEqual([SESSION, SIGNING]);
    expect(count(session, /offerEmailSigner\(/g)).toBe(1);
    // The effect's way out is the take-back the offer returns.
    expect(session).toMatch(/if \(wallet === null\) return;\s*return offerEmailSigner\(/);
  });

  it("loses the handle the moment Sign out is pressed", () => {
    expect(withCode(/\bwithdrawEmailSigner\b/)).toEqual([KEPT, SIGNING]);
    expect(code(KEPT)).toMatch(/export function forgetAddress\(\): void \{\s*withdrawEmailSigner\(\);/);
    expect(code(KEPT)).toMatch(
      /export function beginSignOut\(\): void \{\s*useAccountStore\.getState\(\)\.setSignOutPending\(true\);\s*forgetAddress\(\);\s*\}/,
    );
  });
});

describe("signing with the email account: the one function that reaches the provider", () => {
  const signing = code(SIGNING);

  it("is called by the signing door and by nothing else", () => {
    expect(withCode(/\b(signWithEmailAccount|emailSignerAddress)\b/)).toEqual([SIGNING, DOOR]);
  });

  it("is all the module gives out: the handle itself stays inside", () => {
    const given = [...signing.matchAll(/^export (?:async )?(?:function|class|const|let|var|type|interface) (\w+)/gm)].map((m) => m[1]);
    expect(given.sort()).toEqual([
      "EmailAccountNotReadyError",
      "EmailSignatureError",
      "NotAnOwnerActionError",
      "PROVIDER_WAIT_MS",
      "PersonalSign",
      "emailSignerAddress",
      "offerEmailSigner",
      "signWithEmailAccount",
      "withdrawEmailSigner",
    ]);
    expect(count(signing, /\bexport\b/g)).toBe(9);
    expect(signing).toMatch(/^let current: Offer \| null = null;$/m);
    expect(signing).toMatch(/^let signOuts = 0;$/m);
    // A sign-out is counted where the handle is withdrawn, and nowhere else.
    expect(signing).toMatch(/export function withdrawEmailSigner\(\): void \{\s*current = null;\s*signOuts \+= 1;\s*\}/);
    expect(count(signing, /signOuts \+= 1|signOuts = |signOuts-|signOuts\+\+/g)).toBe(2);
  });

  it("checks the text first, asks the provider once with the text unchanged, and checks what comes back", () => {
    const fn = signing.slice(signing.indexOf("export async function signWithEmailAccount"));
    const steps = places(fn, [
      "if (!isOwnerActionMessage(message)) throw new NotAnOwnerActionError();",
      "if (offer === null || !same(offer.address, expected)) throw new EmailAccountNotReadyError();",
      "const signOutsBefore = signOuts;",
      "answer = await answerInTime(offer.personalSign(message));",
      'if (typeof answer !== "string" || !SIGNATURE.test(answer)) throw new EmailSignatureError();',
      "signer = await recoverMessageAddress({ message, signature });",
      "if (!same(signer, offer.address)) throw new EmailSignatureError();",
      "const now = current;",
      "if (signOuts !== signOutsBefore || now === null || !same(now.address, offer.address)) throw new EmailAccountNotReadyError();",
      "return signature;",
    ]);
    expect(steps.map((s) => s.times)).toEqual(steps.map(() => 1));
    expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
    expect(count(signing, /\.personalSign\(/g)).toBe(1);
    // 65 bytes as hex, and nothing shorter, longer or looser.
    expect(signing).toContain("const SIGNATURE = /^0x[0-9a-fA-F]{130}$/;");
    expect(signing).toContain("const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();");
    // One way out with a signature.
    expect(count(fn, /\breturn\b/g)).toBe(1);
  });

  it("is plain: no provider kit, no React, no storage, no request and no log of its own", () => {
    expect([...signing.matchAll(/from "([^"]+)"/g)].map((m) => m[1]).sort()).toEqual(["../owner-actions/message", "viem"]);
    expect(signing).not.toMatch(/fetch\(|console\.|AsyncStorage|setItem\(|useAccountStore|useState|useEffect/);
  });
});

describe("signing with the email account: the door", () => {
  const door = code(DOOR);

  it("is the only caller's only way in, joined to the tested sign-then-send", () => {
    expect(withCode(/\bsignOwnerActionMessage\b/)).toEqual([HOOKS, DOOR]);
    expect(withCode(/\bperformOwnerAction\b/)).toEqual([HOOKS, RUN]);
    const hooks = code(HOOKS);
    expect(hooks).toMatch(/if \(phase === "signing" \|\| phase === "submitting"\) return;/);
    expect(hooks).toMatch(
      /const outcome = await performOwnerAction\(input, \{\s*sign: signOwnerActionMessage,\s*submit: submitOwnerAction,\s*now: Date\.now,\s*onPhase: setPhase,\s*stillWanted: \(\) => timesLeft\.current === visit,\s*\}\);/,
    );
    // "Still wanted" means the person has not left the confirm screen since they
    // asked: not closed it, and not gone to another tab, which keeps it alive.
    expect(hooks).toMatch(
      /const timesLeft = useRef\(0\);\s*useFocusEffect\(\s*useCallback\(\s*\(\) => \(\) => \{\s*timesLeft\.current \+= 1;\s*\},\s*\[\],\s*\),\s*\);\s*return timesLeft;/,
    );
    expect(count(hooks, /timesLeft\.current (\+=|=) /g)).toBe(1);
    expect(count(hooks, /const visit = timesLeft\.current;/g)).toBe(2);
    expect(count(hooks, /stillWanted: /g)).toBe(2);
    expect(count(hooks, /stillWanted: \(\) => timesLeft\.current === visit,/g)).toBe(2);
    // Taken when they ask, before anything else is waited for.
    expect(hooks).toMatch(/setError\(null\);\s*const visit = timesLeft\.current;\s*const outcome = await performOwnerAction\(/);
    expect(hooks).toMatch(
      /const onScreen = useRef\(true\);\s*useEffect\(\(\) => \{\s*onScreen\.current = true;\s*return \(\) => \{\s*onScreen\.current = false;\s*\};\s*\}, \[\]\);/,
    );
    expect(count(hooks, /onScreen\.current = /g)).toBe(2);
    expect(hooks).toMatch(
      /if \(outcome\.ok\) \{\s*setResult\(outcome\.view\);\s*setPhase\("done"\);\s*\} else \{\s*setError\(outcome\.error\);\s*setPhase\("error"\);\s*\}/,
    );
    // Imported and handed over: neither is called from the hook itself. The
    // second hand-over is the request to clear a report, pinned below.
    expect(count(hooks, /\bsignOwnerActionMessage\b/g)).toBe(3);
    expect(count(hooks, /sign: signOwnerActionMessage,/g)).toBe(2);
    expect(count(hooks, /\bsubmitOwnerAction\b/g)).toBe(2);
    expect(count(hooks, /setPhase\("done"\)/g)).toBe(1);
  });

  it("runs the text check first for both accounts, then sends each account its own way", () => {
    const phoneKey = "getSigning" + "Key"; // in parts: CI's custody rule greps this file too
    const fn = door.slice(door.indexOf("export async function signOwnerActionMessage"));
    const steps = places(fn, [
      "if (!isOwnerActionMessage(message)) throw new UnscopedMessageError();",
      'if (signAs === "email") return signAsEmailAccount(expectedSigner, message, stillWanted);',
      'if (signAs !== "phone") throw new UnknownAccountError();',
      `const pk = await ${phoneKey}(undefined, authPrompt);`,
      "const account = privateKeyToAccount(pk);",
      "if (account.address.toLowerCase() !== expectedSigner.toLowerCase()) throw new KeyMismatchError();",
      "return account.signMessage({ message });",
    ]);
    expect(steps.map((s) => s.times)).toEqual(steps.map(() => 1));
    expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
    // The text check is the first thing the door does.
    expect(fn).toMatch(/\): Promise<Hex> \{\s*if \(!isOwnerActionMessage\(message\)\) throw new UnscopedMessageError\(\);/);
    expect(fn).toMatch(/signAs: SigningAccount = "phone",\s*stillWanted: \(\) => boolean = \(\) => true,\s*\): Promise<Hex> \{/);
  });

  it("for the email account: one at a time, signed-in account, holder on record, still wanted, phone unlock, provider, in that order", () => {
    const way = door.slice(door.indexOf("async function signAsEmailAccount"), door.indexOf("export async function signOwnerActionMessage"));
    const steps = places(way, [
      "if (emailConfirmationOpen) throw new ConfirmationOpenError();",
      "emailConfirmationOpen = true;",
      "const signedIn = emailSignerAddress();",
      "if (signedIn === null || !sameAddress(signedIn, expectedSigner)) throw new EmailAccountNotReadyError();",
      "const tokenId = ownerActionTokenId(message);",
      "const prompt = promptForMessage(message);",
      "if (tokenId === null || prompt === null) throw new UnscopedMessageError();",
      "holder = (await readOnChainAsset(tokenId)).owner;",
      'if (typeof holder !== "string" || !sameAddress(holder, signedIn)) throw new ItemNotHeldError();',
      "if (stillWanted() !== true) throw new NoLongerWantedError();",
      "await confirmPhoneUnlock(prompt);",
      "return await signWithEmailAccount(signedIn, message);",
      "emailConfirmationOpen = false;",
    ]);
    // The request is open from its first line until it ends, however it ends.
    expect(way).toMatch(/\{\s*if \(emailConfirmationOpen\) throw new ConfirmationOpenError\(\);\s*emailConfirmationOpen = true;\s*try \{/);
    expect(way).toMatch(/\} finally \{\s*emailConfirmationOpen = false;\s*\}\s*\}\s*$/);
    expect(count(door, /emailConfirmationOpen = /g)).toBe(3);
    expect(door).toMatch(/^let emailConfirmationOpen = false;$/m);
    expect(steps.map((s) => s.times)).toEqual(steps.map(() => 1));
    expect(steps.map((s) => s.at)).toEqual([...steps.map((s) => s.at)].sort((a, b) => a - b));
    // One way out with a signature, and it is the last step.
    expect(count(way, /\breturn\b/g)).toBe(1);
    expect(count(door, /signWithEmailAccount\(/g)).toBe(1);
    expect(count(door, /confirmPhoneUnlock\(/g)).toBe(1);
  });

  it("asks the phone through one small file, the only one that imports the unlock module", () => {
    expect(withText(/expo-local-authentication/)).toEqual([UNLOCK]);
    const unlock = code(UNLOCK);
    expect([...unlock.matchAll(/import\s*\{([^}]*)\}\s*from\s*"expo-local-authentication"/g)].map((m) => m[1].trim())).toEqual([
      "authenticateAsync",
    ]);
    expect(withCode(/\bconfirmPhoneUnlock\b/)).toEqual([DOOR, UNLOCK]);
    expect(count(unlock, /authenticateAsync\(/g)).toBe(1);
    expect(unlock).toMatch(/disableDeviceFallback: false,/);
    // The tested rule decides, and "unlocked" is the only way to return.
    expect(unlock).toMatch(/const outcome = unlockOutcome\(answer\);\s*if \(outcome === "unlocked"\) return;/);
    expect(count(unlock.slice(unlock.indexOf("export async function confirmPhoneUnlock")), /\breturn\b/g)).toBe(1);
    // Nothing is remembered from one signature to the next.
    expect(unlock).not.toMatch(/^(let|var) /m);
    expect(unlock).not.toMatch(/AsyncStorage|setItem\(|useState|Date\.now/);
  });

  it("keeps the email account out of every other file of the phone's key", () => {
    const reachesAccount = /from "(\.\.?\/)+account\//;
    expect(withCode(reachesAccount).filter((path) => path.startsWith("src/wallet/"))).toEqual([DOOR]);
    expect([...door.matchAll(/from "(\.\.\/account\/[^"]+)"/g)].map((m) => m[1])).toEqual(["../account/signing"]);
  });

  it("does not log, and makes no request of its own", () => {
    for (const path of [DOOR, UNLOCK, SIGNING, RUN]) {
      expect({ path, logs: /console\./.test(source(path)), fetches: /\bfetch\(/.test(source(path)) }).toEqual({ path, logs: false, fetches: false });
    }
  });
});

describe("asking the brand to clear a report (SEC-RESET-002 section 11, flow B)", () => {
  const hooks = code(HOOKS);
  const panel = code("src/components/OwnerActionsPanel.tsx");
  const detail = code("src/screens/VaultDetailScreen.tsx");
  const screen = code("src/screens/ClearRequestScreen.tsx");
  const rules = code("src/owner-actions/clear-request.ts");

  it("goes through the same door, joined to the tested sign-then-send, one at a time", () => {
    expect(withCode(/\bperformClearRequest\b/)).toEqual(["src/owner-actions/clear-request.ts", HOOKS]);
    expect(withCode(/\bsubmitClearRequest\b/)).toEqual(["src/owner-actions/api.ts", HOOKS]);
    expect(hooks).toMatch(
      /if \(running\.current\) return null;\s*running\.current = true;\s*const visit = timesLeft\.current;\s*try \{\s*return await performClearRequest\(input, \{\s*sign: signOwnerActionMessage,\s*submit: submitClearRequest,\s*now: Date\.now,\s*onPhase: setBusy,\s*stillWanted: \(\) => timesLeft\.current === visit,\s*\}\);\s*\} finally \{\s*running\.current = false;/,
    );
  });

  it("is offered to the holder of a reported item only, by the tested rule", () => {
    expect(panel).toMatch(/const reported = reportedNotice\(stateCode, isOwner, feed\.clearRequest\);/);
    expect(panel).toMatch(/\{reported\.canAsk \? \(\s*<Pressable\s*onPress=\{\(\) => onAskToClear\(account\)\}/);
    expect(count(panel, /onAskToClear\(/g)).toBe(1);
    expect(detail).toMatch(
      /onAskToClear=\{\(account\) =>\s*navigation\.navigate\("AskToClear", \{ tokenId: asset\.tokenId, assetName: asset\.name, account \}\)\s*\}/,
    );
  });

  it("the screen confirms only with a tap that passed the tested rule, for the account that holds the item", () => {
    expect(screen).toMatch(/const got = clearTapOf\(outcome, sun, device, tokenId, at\);\s*if \(got\.ok\) setTap\(got\.tap\);\s*else setProblem\(got\.error\);/);
    // A tap is set in one place only, and a new reading drops the one before it.
    expect(count(screen, /setTap\((?!null\))/g)).toBe(1);
    expect(screen).toMatch(/setProblem\(null\);\s*setTap\(null\);\s*const sun = await reader\.startScan\(\);/);
    expect(screen).toMatch(/const confirm = async \(\) => \{\s*if \(tap === null\) return;/);
    expect(screen).toMatch(
      /await ask\(\{ tokenId, reason, owner, account, tap, prompt: actionPrompt\(REQUEST_CLEAR, tokenId\) \}\);/,
    );
    expect(count(screen, /\bask\(/g)).toBe(1);
    expect(screen).toMatch(/const account: AccountKind = route\.params\.account === "email" \? "email" : "phone";/);
    expect(screen).toMatch(/const owner = addressOf\(account, activeAddress, emailAddress\) as Address \| null;/);
    // The value the tag was checked with is the value that is sent.
    expect(count(screen, /phoneValue\(\)/g)).toBe(1);
  });

  it("stops reading when the screen is left, and does nothing after that", () => {
    expect(screen).toMatch(/stopReading\.current = reading \? reader\.cancel : null;\s*useFocusEffect\(useCallback\(\(\) => \(\) => stopReading\.current\?\.\(\), \[\]\)\);/);
    expect(screen).toMatch(/if \(sun === null \|\| !onScreen\.current\) return;/);
    expect(screen).toMatch(/if \(!onScreen\.current\) return;\s*setChecking\(false\);\s*const got = clearTapOf/);
    expect(screen).toMatch(/if \(outcome === null \|\| !onScreen\.current\) return;/);
    // The tap is as old as its reading, not as its check.
    expect(screen).toMatch(/const at = Date\.now\(\);\s*setChecking\(true\);\s*startTap\(sun, at, async \(\) => \[\]\);/);
  });

  it("takes no words from the person, and keeps nothing on the phone", () => {
    for (const text of [screen, rules]) {
      expect(text).not.toMatch(/TextInput|AsyncStorage|setItem\(|addToHistory|console\./);
    }
    expect(rules).not.toMatch(/\bfetch\(/);
  });
});

describe("Manage on an item's page", () => {
  const panel = code("src/components/OwnerActionsPanel.tsx");
  const detail = code("src/screens/VaultDetailScreen.tsx");
  const screen = code("src/screens/OwnerActionScreen.tsx");

  it("shows for the account that holds the item on record, and for nobody else", () => {
    // The holder comes from the registry read; our API's shortened address never matches.
    expect(detail).toMatch(/const onChain = useOnChainOwner\(tokenId, refresh\);\s*const owner = onChain\?\.owner \?\? asset\?\.owner \?\? "";/);
    expect(detail).toMatch(/const emailAddress = useAccountStore\(\(s\) => s\.address\);/);
    expect(detail).toMatch(
      /<OwnerActionsPanel\s*tokenId=\{asset\.tokenId\}\s*stateCode=\{stateCode\}\s*owner=\{owner\}\s*activeAddress=\{activeAddress\}\s*emailAddress=\{emailAddress\}/,
    );
    expect(panel).toMatch(
      /const account = accountHolding\(owner, activeAddress, emailAddress\);\s*const holder = account === null \? null : addressOf\(account, activeAddress, emailAddress\);\s*const isOwner = account !== null && holder !== null;/,
    );
    expect(panel).toMatch(/if \(!isOwner \|\| account === null\) return null;/);
    expect(panel.indexOf("if (!isOwner || account === null) return null;")).toBeLessThan(panel.indexOf("<View style={styles.section}>"));
  });

  it("reads what was done before, and a retire that is waiting, for the account that holds the item", () => {
    expect(panel).toMatch(/const feed = useOwnerActionsFeed\(tokenId, isOwner \? holder : null\);/);
    expect(panel).toMatch(
      /const ctx = \{ stateCode, isOwner, saleState: sale\.saleState, pendingRecycle: feed\.pendingRecycle !== null \};\s*const actions = availableActions\(ctx\);/,
    );
    expect(code(HOOKS)).toMatch(
      /const pendingRecycle = actions\.find\(\(a\) => a\.action === "recycle" && a\.status === "scheduled"\) \?\? null;/,
    );
  });

  it("hands the holding account on, so that account signs", () => {
    expect(panel).toMatch(/onPress=\{\(\) => onAction\(a, account\)\}/);
    expect(detail).toMatch(
      /onAction=\{\(action, account\) =>\s*navigation\.navigate\("OwnerAction", \{ tokenId: asset\.tokenId, assetName: asset\.name, action, account \}\)\s*\}/,
    );
    expect(screen).toMatch(/const account: AccountKind = route\.params\.account === "email" \? "email" : "phone";/);
    expect(screen).toMatch(/const emailAddress = useAccountStore\(\(s\) => s\.address\);/);
    expect(screen).toMatch(/const owner = addressOf\(account, activeAddress, emailAddress\) as Address \| null;/);
    expect(screen).toMatch(
      /void run\(\{\s*tokenId,\s*action,\s*params,\s*owner,\s*account,\s*prompt: actionPrompt\(action, tokenId\),\s*\}\);/,
    );
    // What an action carries comes from the tested builder, for both accounts.
    expect(screen).toMatch(
      /const params = useMemo<OwnerActionParams>\(\(\) => actionParams\(action, \{ chip, note, price \}\), \[action, chip, note, price\]\);/,
    );
    // Built once, handed to the signer once (route.params is the navigator's, not this).
    expect(count(screen, /(?<!route\.)\bparams\b/g)).toBe(2);
    expect(count(screen, /\brun\(/g)).toBe(1);
  });

  it("offers no confirm without an address for that account, and checks the form first", () => {
    const noOwner = screen.indexOf("if (!owner) {");
    expect(noOwner).toBeGreaterThan(-1);
    expect(noOwner).toBeLessThan(screen.indexOf("const onConfirm"));
    expect(screen).toMatch(/const onConfirm = \(\) => \{\s*const v = validate\(\);\s*setInputError\(v\);\s*if \(v\) return;\s*void run\(/);
    expect(screen).toMatch(/account === "email" \? ACCOUNT_COPY\.manage\.signInFirst : "Set up My items first\."/);
  });

  it("says the phone will ask, and which account confirms", () => {
    expect(screen).toMatch(/You'll confirm with Face ID, your fingerprint or your passcode\./);
    expect(screen).toMatch(/\{account === "email" \? <Text style=\{styles\.note\}>\{ACCOUNT_COPY\.manage\.signedWith\}<\/Text> : null\}/);
  });

  it("keeps Send with the key made on this phone: nothing is sent from the email account", () => {
    expect(detail).toMatch(
      /const canTransfer =\s*!!asset &&\s*!!activeAddress &&\s*stateCode === STATE_CLAIMED &&\s*owner\.toLowerCase\(\) === activeAddress\.toLowerCase\(\);/,
    );
    // The email account's address is read once and goes to the Manage section only.
    expect(count(detail, /\bemailAddress\b/g)).toBe(3);
    expect(detail).toMatch(/\{canTransfer \? \(\s*<Pressable\s*onPress=\{\(\) => navigation\.navigate\("Transfer", \{ tokenId: asset\.tokenId, assetName: asset\.name \}\)\}/);
    // The files that send, receive and hold the phone's key know nothing of the email account.
    const sending = files.filter(
      (f) => /^src\/screens\/(Transfer|Receive)Screen\.tsx$/.test(f.path) || (f.path.startsWith("src/wallet/") && f.path !== DOOR),
    );
    expect(sending.length).toBeGreaterThan(10);
    for (const f of sending) {
      expect({
        path: f.path,
        reachesAccount: /from "(\.\.?\/)+account\/|emailAddress|useAccountStore|EmailSigner|signWithEmailAccount/.test(code(f.path)),
      }).toEqual({ path: f.path, reachesAccount: false });
    }
  });
});
