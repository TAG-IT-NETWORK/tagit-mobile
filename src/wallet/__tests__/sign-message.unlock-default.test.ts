/**
 * The phone-unlock module is native code, so jest.config.js maps it to a
 * stand-in (test-support/phone-unlock-refused.js). This file sets no answer
 * for the phone on purpose: the stand-in must refuse, so a test that forgets
 * to say what the phone answers can never reach an email-account signature.
 */
jest.mock("../embedded", () => ({ getSigningKey: jest.fn() }));
jest.mock("../../vault/useOnChainOwner", () => ({ readOnChainAsset: jest.fn() }));

import { authenticateAsync } from "expo-local-authentication";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { signOwnerActionMessage } from "../sign-message";
import { UnlockFailedError, unlockOutcome } from "../unlock";
import { offerEmailSigner, withdrawEmailSigner } from "../../account/signing";
import { ownerActionMessage } from "../../owner-actions/message";
import { readOnChainAsset } from "../../vault/useOnChainOwner";

const emailKey = privateKeyToAccount(generatePrivateKey());
const provider = jest.fn(async (text: string): Promise<unknown> => emailKey.signMessage({ message: text }));

describe("with nothing said about the phone's answer", () => {
  afterEach(() => withdrawEmailSigner());

  it("the stand-in for the phone refuses", async () => {
    expect(unlockOutcome(await authenticateAsync({ promptMessage: "x" }))).toBe("failed");
  });

  it("so the email account signs nothing", async () => {
    offerEmailSigner(emailKey.address, provider);
    (readOnChainAsset as jest.Mock).mockResolvedValue({ owner: emailKey.address, stateCode: 4 });
    const message = ownerActionMessage("62", "flag", { reason: "lost" }, 1757500000000);
    await expect(signOwnerActionMessage(emailKey.address, message, "x", "email")).rejects.toBeInstanceOf(UnlockFailedError);
    expect(provider).not.toHaveBeenCalled();
  });
});
