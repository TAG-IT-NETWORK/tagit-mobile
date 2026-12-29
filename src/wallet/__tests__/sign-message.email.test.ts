/**
 * The signing door, for the email account (SEC-RESET-002 section 13, flow B,
 * "Tests to require"). The phone account's own tests are next to this file,
 * in sign-message.test.ts, and are not changed.
 *
 * Stand-ins at the three edges, everything between them real:
 *   - the phone's unlock module (native code): each test sets its answer;
 *   - the registry read (network): each test sets who holds the item;
 *   - the sign-in provider: a real key made for the test, offered through the
 *     real src/account/signing, so signatures are checked for real.
 */
jest.mock("../embedded", () => ({ getSigningKey: jest.fn() }));
jest.mock("expo-local-authentication", () => ({ authenticateAsync: jest.fn() }));
jest.mock("../../vault/useOnChainOwner", () => ({ readOnChainAsset: jest.fn() }));

import { authenticateAsync } from "expo-local-authentication";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { verifyMessage, zeroAddress, type Address } from "viem";
import {
  ConfirmationOpenError,
  HolderCheckFailedError,
  ItemNotHeldError,
  NoLongerWantedError,
  UnknownAccountError,
  UnscopedMessageError,
  signOwnerActionMessage,
  type SigningAccount,
} from "../sign-message";
import { KeyMismatchError } from "../signer";
import { NoScreenLockError, UnlockCancelledError, UnlockFailedError } from "../unlock";
import { getSigningKey } from "../embedded";
import { EmailAccountNotReadyError, EmailSignatureError, offerEmailSigner, withdrawEmailSigner } from "../../account/signing";
import { clearRequestMessage, ownerActionMessage } from "../../owner-actions/message";
import { readOnChainAsset } from "../../vault/useOnChainOwner";

const phonePk = generatePrivateKey();
const PHONE = privateKeyToAccount(phonePk).address;
const emailKey = privateKeyToAccount(generatePrivateKey());
const EMAIL = emailKey.address;
const strangerKey = privateKeyToAccount(generatePrivateKey());
const STRANGER = strangerKey.address;

const TS = 1757500000000;
// A server golden vector (src/owner-actions/__tests__/message.test.ts).
const GOLDEN = "TAG IT owner action\ntoken: 55\naction: flag\nparams-sha256: 9803284b5d251036736dd13c9b23726d0f652a490dbf451e2f792907d5f8f417\nts: 1757500000000";
const MSG = ownerActionMessage("55", "flag", { reason: "stolen", note: "Taken from my car in Boston" }, TS);
const NOT_AN_ACTION = [
  "Sign in to Example\nnonce: 1",
  MSG + "\nextra: 1",
  "TAG IT owner action\ntoken: 55\naction: transfer\nparams-sha256: none\nts: 1",
  "0xdeadbeef",
  "",
];

const unlock = authenticateAsync as jest.Mock;
const phoneKey = getSigningKey as jest.Mock;
const holderRead = readOnChainAsset as jest.Mock;
const provider = jest.fn();

/** What happened, in order. */
let order: string[] = [];

/** Lets everything that can run now, run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const RETIRE = ownerActionMessage("58", "recycle", { reason: "end of life", method: "self" }, TS);

function holderIs(address: Address) {
  holderRead.mockImplementation(async () => {
    order.push("holder");
    return { owner: address, stateCode: 4 };
  });
}

function phoneAnswers(answer: unknown) {
  unlock.mockImplementation(async () => {
    order.push("unlock");
    return answer;
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  order = [];
  withdrawEmailSigner();
  provider.mockImplementation(async (text: string) => {
    order.push("provider");
    return emailKey.signMessage({ message: text });
  });
  offerEmailSigner(EMAIL, provider);
  phoneKey.mockImplementation(async () => {
    order.push("phone-key");
    return phonePk;
  });
  holderIs(EMAIL);
  phoneAnswers({ success: true });
});

const nothingWasTouched = () => {
  expect(order).toEqual([]);
  expect(phoneKey).not.toHaveBeenCalled();
  expect(unlock).not.toHaveBeenCalled();
  expect(holderRead).not.toHaveBeenCalled();
  expect(provider).not.toHaveBeenCalled();
};

describe("any text that is not an owner action is refused before either account signs", () => {
  it.each(NOT_AN_ACTION)("the email account: %j", async (text) => {
    await expect(signOwnerActionMessage(EMAIL, text, "x", "email")).rejects.toBeInstanceOf(UnscopedMessageError);
    nothingWasTouched();
  });

  it.each(NOT_AN_ACTION)("this phone's account: %j", async (text) => {
    await expect(signOwnerActionMessage(PHONE, text, "x", "phone")).rejects.toBeInstanceOf(UnscopedMessageError);
    await expect(signOwnerActionMessage(PHONE, text, "x")).rejects.toBeInstanceOf(UnscopedMessageError);
    nothingWasTouched();
  });

  it("the email account, with nobody signed in: the text is refused first, before the door looks at who is signed in", async () => {
    withdrawEmailSigner();
    for (const text of NOT_AN_ACTION) {
      await expect(signOwnerActionMessage(EMAIL, text, "x", "email")).rejects.toBeInstanceOf(UnscopedMessageError);
    }
    nothingWasTouched();
  });

  it("and for an account the app does not have", async () => {
    await expect(signOwnerActionMessage(EMAIL, NOT_AN_ACTION[0], "x", "card" as SigningAccount)).rejects.toBeInstanceOf(
      UnscopedMessageError,
    );
    nothingWasTouched();
  });
});

describe("the request to clear a report, with the email account", () => {
  const ASK = clearRequestMessage("55", "found-it", TS);

  it("takes the same steps, and the phone's prompt names what is signed", async () => {
    const signature = await signOwnerActionMessage(EMAIL, ASK, "anything the screen says", "email");
    expect(order).toEqual(["holder", "unlock", "provider"]);
    expect(holderRead).toHaveBeenCalledWith("55");
    expect(unlock.mock.calls[0][0]).toMatchObject({ promptMessage: "Ask to clear the report — item 55" });
    await expect(verifyMessage({ address: EMAIL, message: ASK, signature })).resolves.toBe(true);
  });

  it("is refused for an item the account does not hold, and for another server", async () => {
    holderIs(STRANGER);
    await expect(signOwnerActionMessage(EMAIL, ASK, "x", "email")).rejects.toBeInstanceOf(ItemNotHeldError);
    expect(provider).not.toHaveBeenCalled();
    order = [];
    holderRead.mockClear();
    await expect(
      signOwnerActionMessage(EMAIL, ASK.replace("host: api.tagit.network", "host: evil.example"), "x", "email"),
    ).rejects.toBeInstanceOf(UnscopedMessageError);
    nothingWasTouched();
  });
});

describe("signing an owner action with the email account", () => {
  it("checks the holder, then asks the phone to unlock, then asks the provider: in that order, once each", async () => {
    const signature = await signOwnerActionMessage(EMAIL, MSG, "Report lost or stolen — item 55", "email");
    expect(order).toEqual(["holder", "unlock", "provider"]);
    expect(signature).toMatch(/^0x[0-9a-f]{130}$/);
  });

  it("signs the server's golden text: the server's own check passes", async () => {
    expect(MSG).toBe(GOLDEN);
    const signature = await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    expect(provider).toHaveBeenCalledWith(GOLDEN);
    await expect(verifyMessage({ address: EMAIL, message: GOLDEN, signature })).resolves.toBe(true);
    await expect(verifyMessage({ address: PHONE, message: GOLDEN, signature })).resolves.toBe(false);
  });

  it("never reads the key made on this phone", async () => {
    await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    expect(phoneKey).not.toHaveBeenCalled();
  });

  it("shows on the unlock prompt what is being confirmed", async () => {
    await signOwnerActionMessage(EMAIL, MSG, "Report lost or stolen — item 55", "email");
    expect(unlock.mock.calls[0][0]).toMatchObject({ promptMessage: "Report lost or stolen — item 55", disableDeviceFallback: false });
  });

  it("asks the phone before every signature", async () => {
    await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    expect(order).toEqual(["holder", "unlock", "provider", "holder", "unlock", "provider"]);
  });

  it("takes the address in any letter case", async () => {
    const signature = await signOwnerActionMessage(EMAIL.toLowerCase() as Address, MSG, "x", "email");
    await expect(verifyMessage({ address: EMAIL, message: MSG, signature })).resolves.toBe(true);
  });
});

describe("no phone unlock means no signature", () => {
  it.each([
    ["a phone with no screen lock", { success: false, error: "not_enrolled" }, NoScreenLockError],
    ["no passcode set", { success: false, error: "passcode_not_set" }, NoScreenLockError],
    ["too many tries", { success: false, error: "lockout" }, UnlockFailedError],
    ["a failed try", { success: false, error: "authentication_failed" }, UnlockFailedError],
    ["an answer the app does not know", { success: false, error: "something_new" }, UnlockFailedError],
    ["no answer at all", undefined, UnlockFailedError],
    ["success with an error beside it", { success: true, error: "lockout" }, UnlockFailedError],
    ["the word true instead of true", { success: "true" }, UnlockFailedError],
  ])("%s", async (_name, answer, refusal) => {
    phoneAnswers(answer);
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(refusal);
    expect(provider).not.toHaveBeenCalled();
    expect(order).toEqual(["holder", "unlock"]);
  });

  it("a phone that cannot ask", async () => {
    unlock.mockRejectedValue(new Error("native module missing"));
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(UnlockFailedError);
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("cancel means no signature", () => {
  it.each(["user_cancel", "system_cancel", "app_cancel"])("%s", async (error) => {
    phoneAnswers({ success: false, error });
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(UnlockCancelledError);
    expect(provider).not.toHaveBeenCalled();
    expect(order).toEqual(["holder", "unlock"]);
  });

  it("and the next try asks again", async () => {
    phoneAnswers({ success: false, error: "user_cancel" });
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(UnlockCancelledError);
    phoneAnswers({ success: true });
    await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    expect(order).toEqual(["holder", "unlock", "holder", "unlock", "provider"]);
  });
});

describe("a signature for an item the email account does not hold is refused in the app", () => {
  it.each([
    ["this phone's account holds it", PHONE],
    ["a stranger holds it", STRANGER],
    ["nobody holds it", zeroAddress],
  ])("%s: no unlock is asked, nothing is signed", async (_name, holder) => {
    holderIs(holder);
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(ItemNotHeldError);
    expect(order).toEqual(["holder"]);
    expect(unlock).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("asks the registry about the item named in the text that is signed", async () => {
    await signOwnerActionMessage(EMAIL, ownerActionMessage("66", "delist", {}, TS), "x", "email");
    expect(holderRead).toHaveBeenCalledTimes(1);
    expect(holderRead).toHaveBeenCalledWith("66");
  });

  it("refuses when the holder cannot be read: not knowing is not a yes", async () => {
    holderRead.mockRejectedValue(new Error("rpc down"));
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(HolderCheckFailedError);
    expect(unlock).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it.each([
    ["no holder in the answer", { stateCode: 4 }],
    ["a shortened address", { owner: `${EMAIL.slice(0, 6)}…${EMAIL.slice(-4)}`, stateCode: 4 }],
    ["an empty holder", { owner: "", stateCode: 4 }],
  ])("refuses a holder answer that is not this account's address: %s", async (_name, answer) => {
    holderRead.mockResolvedValue(answer);
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(ItemNotHeldError);
    expect(unlock).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("who is signed in", () => {
  it("nobody: nothing is read, asked or signed", async () => {
    withdrawEmailSigner();
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    nothingWasTouched();
  });

  it("someone other than the account the screen showed: nothing is read, asked or signed", async () => {
    await expect(signOwnerActionMessage(STRANGER, MSG, "x", "email")).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    nothingWasTouched();
  });

  it("the holder is compared with the signed-in account, not with the address a screen passed", async () => {
    // The screen shows the stranger's address, and the registry agrees the
    // stranger holds the item. The signed-in account is still not the stranger.
    holderIs(STRANGER);
    await expect(signOwnerActionMessage(STRANGER, MSG, "x", "email")).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("a provider that signs with another account is not believed", async () => {
    provider.mockImplementation(async (text: string) => strangerKey.signMessage({ message: text }));
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email")).rejects.toBeInstanceOf(EmailSignatureError);
  });
});

describe("which account signs", () => {
  it("an account the app does not have is refused, never guessed", async () => {
    for (const other of ["card", "", "EMAIL", "Phone", null, 1] as unknown as SigningAccount[]) {
      await expect(signOwnerActionMessage(EMAIL, MSG, "x", other)).rejects.toBeInstanceOf(UnknownAccountError);
    }
    nothingWasTouched();
  });

  it("this phone's account never goes near the email account's unlock, holder read or provider", async () => {
    const signature = await signOwnerActionMessage(PHONE, MSG, "Confirm", "phone");
    expect(order).toEqual(["phone-key"]);
    expect(unlock).not.toHaveBeenCalled();
    expect(holderRead).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
    await expect(verifyMessage({ address: PHONE, message: MSG, signature })).resolves.toBe(true);
  });

  it("left out, it is this phone's account", async () => {
    await signOwnerActionMessage(PHONE, MSG, "Confirm");
    expect(order).toEqual(["phone-key"]);
  });

  it("this phone's key cannot be made to sign for the email account's address", async () => {
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "phone")).rejects.toBeInstanceOf(KeyMismatchError);
    await expect(signOwnerActionMessage(EMAIL, MSG, "x")).rejects.toBeInstanceOf(KeyMismatchError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("the email account cannot be made to sign for this phone's address", async () => {
    holderIs(PHONE);
    await expect(signOwnerActionMessage(PHONE, MSG, "x", "email")).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(phoneKey).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("one confirmation at a time", () => {
  it("a second request while the first is checking the holder is refused, and the one prompt is the first request's", async () => {
    let answerHolder: (answer: unknown) => void = () => undefined;
    holderRead.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          order.push("holder");
          answerHolder = resolve;
        }),
    );
    const first = signOwnerActionMessage(EMAIL, MSG, "x", "email");
    await settle();

    // The person starts a retire while the report is still being checked.
    await expect(signOwnerActionMessage(EMAIL, RETIRE, "x", "email")).rejects.toBeInstanceOf(ConfirmationOpenError);
    expect(order).toEqual(["holder"]);
    expect(unlock).not.toHaveBeenCalled();

    answerHolder({ owner: EMAIL, stateCode: 4 });
    const signature = await first;
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(unlock.mock.calls[0][0].promptMessage).toBe("Report lost or stolen — item 55");
    expect(provider).toHaveBeenCalledTimes(1);
    expect(provider).toHaveBeenCalledWith(MSG);
    await expect(verifyMessage({ address: EMAIL, message: MSG, signature })).resolves.toBe(true);
    await expect(verifyMessage({ address: EMAIL, message: RETIRE, signature })).resolves.toBe(false);
  });

  it("also while the phone's prompt is open", async () => {
    let answerPhone: (answer: unknown) => void = () => undefined;
    unlock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          order.push("unlock");
          answerPhone = resolve;
        }),
    );
    const first = signOwnerActionMessage(EMAIL, MSG, "x", "email");
    await settle();
    expect(order).toEqual(["holder", "unlock"]);

    await expect(signOwnerActionMessage(EMAIL, RETIRE, "x", "email")).rejects.toBeInstanceOf(ConfirmationOpenError);
    expect(unlock).toHaveBeenCalledTimes(1);

    answerPhone({ success: true });
    await first;
    expect(provider).toHaveBeenCalledTimes(1);
    expect(provider).toHaveBeenCalledWith(MSG);
  });

  it("and while the provider is answering", async () => {
    let answerProvider: (answer: unknown) => void = () => undefined;
    provider.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          order.push("provider");
          answerProvider = resolve;
        }),
    );
    const first = signOwnerActionMessage(EMAIL, MSG, "x", "email");
    await settle();
    expect(order).toEqual(["holder", "unlock", "provider"]);

    await expect(signOwnerActionMessage(EMAIL, RETIRE, "x", "email")).rejects.toBeInstanceOf(ConfirmationOpenError);
    expect(order).toEqual(["holder", "unlock", "provider"]);

    answerProvider(await emailKey.signMessage({ message: MSG }));
    await first;
  });

  const endings: Array<[string, () => void, (new () => Error) | null]> = [
    ["a signature", () => undefined, null],
    ["a cancel", () => phoneAnswers({ success: false, error: "user_cancel" }), UnlockCancelledError],
    ["an item it does not hold", () => holderIs(STRANGER), ItemNotHeldError],
    ["a holder that could not be read", () => void holderRead.mockRejectedValueOnce(new Error("rpc down")), HolderCheckFailedError],
    ["nobody signed in", () => withdrawEmailSigner(), EmailAccountNotReadyError],
    ["a provider that failed", () => void provider.mockRejectedValueOnce(new Error("x")), EmailSignatureError],
    ["a person who left", () => undefined, NoLongerWantedError],
  ];

  it.each(endings)("the next request goes through after the first ended with %s", async (_name, arrange, refusal) => {
    arrange();
    const first = signOwnerActionMessage(EMAIL, MSG, "x", "email", () => refusal !== NoLongerWantedError);
    if (refusal === null) await first;
    else await expect(first).rejects.toBeInstanceOf(refusal);

    withdrawEmailSigner();
    offerEmailSigner(EMAIL, provider);
    holderIs(EMAIL);
    phoneAnswers({ success: true });
    const signature = await signOwnerActionMessage(EMAIL, RETIRE, "x", "email");
    await expect(verifyMessage({ address: EMAIL, message: RETIRE, signature })).resolves.toBe(true);
  });

  it("does not hold up this phone's account", async () => {
    let answerHolder: (answer: unknown) => void = () => undefined;
    holderRead.mockImplementationOnce(() => new Promise((resolve) => (answerHolder = resolve)));
    const first = signOwnerActionMessage(EMAIL, MSG, "x", "email");
    await settle();
    const signature = await signOwnerActionMessage(PHONE, MSG, "Confirm", "phone");
    await expect(verifyMessage({ address: PHONE, message: MSG, signature })).resolves.toBe(true);
    answerHolder({ owner: EMAIL, stateCode: 4 });
    await first;
  });
});

describe("a request the person walked away from", () => {
  it("is dropped before the phone is asked: no prompt, no signature", async () => {
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email", () => false)).rejects.toBeInstanceOf(NoLongerWantedError);
    expect(order).toEqual(["holder"]);
    expect(unlock).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("is asked about once, after the holder check and right before the prompt", async () => {
    const wanted = jest.fn(() => {
      order.push("wanted?");
      return true;
    });
    await signOwnerActionMessage(EMAIL, MSG, "x", "email", wanted);
    expect(order).toEqual(["holder", "wanted?", "unlock", "provider"]);
    expect(wanted).toHaveBeenCalledTimes(1);
  });

  it.each([false, undefined, null, 0, "", "yes", 1])("anything but a plain yes drops it: %j", async (answer) => {
    await expect(signOwnerActionMessage(EMAIL, MSG, "x", "email", (() => answer) as () => boolean)).rejects.toBeInstanceOf(
      NoLongerWantedError,
    );
    expect(unlock).not.toHaveBeenCalled();
    expect(provider).not.toHaveBeenCalled();
  });

  it("left out, the request counts as wanted", async () => {
    await signOwnerActionMessage(EMAIL, MSG, "x", "email");
    expect(order).toEqual(["holder", "unlock", "provider"]);
  });

  it("is not asked for this phone's account, whose prompt comes with reading its key", async () => {
    const wanted = jest.fn(() => false);
    await signOwnerActionMessage(PHONE, MSG, "Confirm", "phone", wanted);
    expect(wanted).not.toHaveBeenCalled();
    expect(order).toEqual(["phone-key"]);
  });
});

describe("what the phone's prompt says", () => {
  it("is built from the text that is signed, whatever the caller passes", async () => {
    await signOwnerActionMessage(EMAIL, RETIRE, "Report lost or stolen — item 55", "email");
    expect(unlock).toHaveBeenCalledTimes(1);
    expect(unlock.mock.calls[0][0].promptMessage).toBe("Recycle — item 58");
    expect(holderRead).toHaveBeenCalledWith("58");
    expect(provider).toHaveBeenCalledWith(RETIRE);
  });

  it("names the action and the item for each of the five actions", async () => {
    const said: string[] = [];
    for (const action of ["flag", "list", "delist", "recycle", "cancel-recycle"] as const) {
      await signOwnerActionMessage(EMAIL, ownerActionMessage("7", action, {}, TS), "", "email");
      said.push(unlock.mock.calls[unlock.mock.calls.length - 1][0].promptMessage);
    }
    expect(said).toEqual([
      "Report lost or stolen — item 7",
      "List for sale — item 7",
      "Remove from sale — item 7",
      "Recycle — item 7",
      "Cancel recycling — item 7",
    ]);
  });

  it("for this phone's account is still the caller's line, handed to the key's own prompt", async () => {
    await signOwnerActionMessage(PHONE, MSG, "Recycle — asset #55", "phone");
    expect(phoneKey).toHaveBeenCalledWith(undefined, "Recycle — asset #55");
  });
});

describe("retire", () => {
  it("is signed like every other action: same door, same unlock, the server's text", async () => {
    const retire = ownerActionMessage("58", "recycle", undefined, TS);
    expect(retire).toBe("TAG IT owner action\ntoken: 58\naction: recycle\nparams-sha256: none\nts: 1757500000000");
    const signature = await signOwnerActionMessage(EMAIL, retire, "Recycle — item 58", "email");
    expect(order).toEqual(["holder", "unlock", "provider"]);
    expect(holderRead).toHaveBeenCalledWith("58");
    await expect(verifyMessage({ address: EMAIL, message: retire, signature })).resolves.toBe(true);
  });

  it("cancelling it within the wait needs the unlock too", async () => {
    const cancel = ownerActionMessage("58", "cancel-recycle", {}, TS);
    phoneAnswers({ success: false, error: "user_cancel" });
    await expect(signOwnerActionMessage(EMAIL, cancel, "x", "email")).rejects.toBeInstanceOf(UnlockCancelledError);
    phoneAnswers({ success: true });
    const signature = await signOwnerActionMessage(EMAIL, cancel, "x", "email");
    await expect(verifyMessage({ address: EMAIL, message: cancel, signature })).resolves.toBe(true);
  });
});

describe("the words a person may see", () => {
  it("are plain, and each says nothing was changed", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|erc|gas|seed|private key|registry|signature)\b/i;
    for (const error of [
      new UnknownAccountError(),
      new ItemNotHeldError(),
      new HolderCheckFailedError(),
      new ConfirmationOpenError(),
      new NoLongerWantedError(),
    ]) {
      expect(error.message).not.toMatch(banned);
      expect(error.message).toMatch(/nothing was changed/i);
    }
  });
});
