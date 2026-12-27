/**
 * What the installed packages do to the app that gets built.
 *
 * Adding the email sign-in kit pulled in a package that made Expo add the
 * "Sign in with Apple" entitlement by itself. The first iPhone build then
 * failed at signing. This resolves the build settings the way a build does
 * and pins what the app asks the phone for, so a new package cannot widen it
 * unseen.
 */
import { execFileSync } from "child_process";
import { join } from "path";

const ROOT = join(__dirname, "..", "..", "..");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { strip, ENTITLEMENT } = require("../../../plugins/without-apple-sign-in") as {
  strip: (entitlements: Record<string, unknown>) => Record<string, unknown>;
  ENTITLEMENT: string;
};

describe("taking Sign in with Apple back out", () => {
  it("drops that entitlement and keeps every other", () => {
    expect(ENTITLEMENT).toBe("com.apple.developer.applesignin");
    const before = {
      "com.apple.developer.applesignin": ["Default"],
      "com.apple.developer.nfc.readersession.formats": ["TAG"],
    };
    expect(strip(before)).toEqual({ "com.apple.developer.nfc.readersession.formats": ["TAG"] });
    expect(before["com.apple.developer.applesignin"]).toEqual(["Default"]);
    expect(strip({})).toEqual({});
  });
});

describe("the app that gets built", () => {
  let config: {
    ios?: { entitlements?: Record<string, unknown>; infoPlist?: Record<string, unknown>; bundleIdentifier?: string };
    android?: { permissions?: string[]; package?: string };
    scheme?: string;
  };

  beforeAll(() => {
    const out = execFileSync(process.execPath, [join(ROOT, "node_modules", "expo", "bin", "cli"), "config", "--type", "introspect", "--json"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 120_000,
      maxBuffer: 32 * 1024 * 1024,
    });
    config = JSON.parse(out);
  }, 130_000);

  it("asks the iPhone for app links and tag reading, and nothing else", () => {
    expect(Object.keys(config.ios?.entitlements ?? {}).sort()).toEqual([
      "com.apple.developer.associated-domains",
      "com.apple.developer.nfc.readersession.formats",
    ]);
    expect(config.ios?.entitlements?.["com.apple.developer.associated-domains"]).toEqual(["applinks:verify.tagit.network"]);
    expect(config.ios?.entitlements?.["com.apple.developer.nfc.readersession.formats"]).toEqual(["TAG"]);
  });

  it("asks Android for the same permissions as before email sign-in, plus the two for the phone's own unlock prompt", () => {
    // USE_BIOMETRIC and USE_FINGERPRINT came with the phone-unlock module
    // (flow B: the phone asks for Face ID, fingerprint or passcode before the
    // email account signs). Both are granted at install: no prompt, and no
    // access to fingerprint or face data, only the right to show the prompt.
    expect([...(config.android?.permissions ?? [])].sort()).toEqual([
      "android.permission.INTERNET",
      "android.permission.NFC",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.USE_BIOMETRIC",
      "android.permission.USE_FINGERPRINT",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ]);
  });

  it("gives the iPhone a reason to show for Face ID, in plain words", () => {
    // Without a reason the unlock prompt would not use Face ID. A person who
    // only signed in with email sees this line the first time the phone asks.
    const reason = config.ios?.infoPlist?.NSFaceIDUsageDescription;
    expect(reason).toBe("TAG IT uses Face ID to confirm it's you before a change to your items.");
    expect(reason).not.toMatch(/\b(wallet|transactions?|token|chain|crypto|key)\b/i);
  });

  it("is the app the sign-in provider was told about", () => {
    expect(config.ios?.bundleIdentifier).toBe("network.tagit.oracular");
    expect(config.android?.package).toBe("network.tagit.oracular");
    expect(config.scheme).toBe("oracular");
  });
});
