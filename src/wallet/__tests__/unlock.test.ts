/**
 * Phone unlock before a signature by the email account (SEC-RESET-002
 * section 13, flow B): no unlock, no signature; cancel, no signature.
 * The phone's own module is native code, so its answer is set by each test.
 */
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));

import { authenticateAsync } from "expo-local-authentication";
import { confirmPhoneUnlock, NoScreenLockError, UnlockCancelledError, UnlockFailedError, unlockOutcome } from "../unlock";

const phone = authenticateAsync as jest.Mock;

beforeEach(() => {
  phone.mockReset();
});

describe("what the phone's answer means", () => {
  it("is an unlock only when it says success, exactly true, with no error", () => {
    expect(unlockOutcome({ success: true })).toBe("unlocked");
    expect(unlockOutcome({ success: true, error: null })).toBe("unlocked");
    expect(unlockOutcome({ success: true, error: undefined, warning: "x" })).toBe("unlocked");
  });

  it.each([
    ["the word true", { success: "true" }],
    ["a one", { success: 1 }],
    ["success with an error beside it", { success: true, error: "user_cancel" }],
    ["success with an unknown error beside it", { success: true, error: "anything" }],
    ["an empty answer", {}],
    ["nothing", undefined],
    ["null", null],
    ["true alone", true],
    ["a list", [true]],
    ["an error that is not text", { success: false, error: { code: 1 } }],
    ["no error given", { success: false }],
  ])("is not an unlock: %s", (_name, answer) => {
    expect(unlockOutcome(answer)).not.toBe("unlocked");
  });

  it.each(["user_cancel", "system_cancel", "app_cancel"])("reads %s as a cancel", (error) => {
    expect(unlockOutcome({ success: false, error })).toBe("cancelled");
  });

  it.each(["not_enrolled", "passcode_not_set"])("reads %s as a phone with no screen lock", (error) => {
    expect(unlockOutcome({ success: false, error })).toBe("no-screen-lock");
  });

  it.each(["lockout", "not_available", "authentication_failed", "timeout", "user_fallback", "missing_usage_description", "unknown: -1, x", ""])(
    "reads %s as a failure",
    (error) => {
      expect(unlockOutcome({ success: false, error })).toBe("failed");
    },
  );
});

describe("asking the phone", () => {
  it("returns after an unlock", async () => {
    phone.mockResolvedValue({ success: true });
    await expect(confirmPhoneUnlock("Report lost or stolen — item 62")).resolves.toBeUndefined();
  });

  it("shows what is being confirmed, and lets the passcode through when there is no Face ID or fingerprint", async () => {
    phone.mockResolvedValue({ success: true });
    await confirmPhoneUnlock("Report lost or stolen — item 62");
    expect(phone).toHaveBeenCalledTimes(1);
    expect(phone).toHaveBeenCalledWith({
      promptMessage: "Report lost or stolen — item 62",
      cancelLabel: "Cancel",
      disableDeviceFallback: false,
      requireConfirmation: true,
      biometricsSecurityLevel: "weak",
    });
  });

  it("still asks when it is given no words to show", async () => {
    phone.mockResolvedValue({ success: true });
    await confirmPhoneUnlock("   ");
    expect(phone.mock.calls[0][0].promptMessage).toBe("Confirm it's you");
  });

  it("asks every time: one unlock does not cover the next signature", async () => {
    phone.mockResolvedValue({ success: true });
    await confirmPhoneUnlock("one");
    await confirmPhoneUnlock("two");
    expect(phone).toHaveBeenCalledTimes(2);
    phone.mockResolvedValue({ success: false, error: "user_cancel" });
    await expect(confirmPhoneUnlock("three")).rejects.toBeInstanceOf(UnlockCancelledError);
    expect(phone).toHaveBeenCalledTimes(3);
  });

  it.each(["user_cancel", "system_cancel", "app_cancel"])("a cancel (%s) is a refusal", async (error) => {
    phone.mockResolvedValue({ success: false, error });
    await expect(confirmPhoneUnlock("x")).rejects.toBeInstanceOf(UnlockCancelledError);
  });

  it.each(["not_enrolled", "passcode_not_set"])("a phone with no screen lock (%s) is a refusal", async (error) => {
    phone.mockResolvedValue({ success: false, error });
    await expect(confirmPhoneUnlock("x")).rejects.toBeInstanceOf(NoScreenLockError);
  });

  it.each([
    ["too many tries", { success: false, error: "lockout" }],
    ["an answer this app does not know", { success: false, error: "something_new" }],
    ["success with an error beside it", { success: true, error: "user_cancel" }],
    ["no answer", undefined],
    ["the word true", { success: "true" }],
  ])("anything else is a refusal: %s", async (_name, answer) => {
    phone.mockResolvedValue(answer);
    await expect(confirmPhoneUnlock("x")).rejects.toBeInstanceOf(UnlockFailedError);
  });

  it("a phone that cannot ask at all is a refusal", async () => {
    phone.mockRejectedValue(new Error("The method or property expo-local-authentication.authenticateAsync is not available"));
    const error = await confirmPhoneUnlock("x").catch((e: Error) => e);
    expect(error).toBeInstanceOf(UnlockFailedError);
    expect((error as Error).message).not.toMatch(/expo|authenticateAsync/);
  });
});

describe("the words a person may see", () => {
  it("are plain, and each says nothing was changed", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|erc|gas|seed|private key|biometric|authenticat\w*)\b/i;
    for (const error of [new UnlockCancelledError(), new NoScreenLockError(), new UnlockFailedError()]) {
      expect(error.message).not.toMatch(banned);
      expect(error.message).toMatch(/nothing was changed/i);
    }
  });
});
