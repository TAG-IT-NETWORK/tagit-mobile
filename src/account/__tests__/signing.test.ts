/**
 * Signing with the email account (SEC-RESET-002 section 13, flow B).
 *
 * The sign-in provider is a stand-in here: a real key made for the test, so
 * every signature is checked for real, the way the server checks it (viem
 * `verifyMessage`: the signer is recovered from the signature and the text).
 */
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { verifyMessage, type Hex } from "viem";
import { isOwnerActionMessage, ownerActionMessage } from "../../owner-actions/message";
import {
  EmailAccountNotReadyError,
  EmailSignatureError,
  NotAnOwnerActionError,
  PROVIDER_WAIT_MS,
  emailSignerAddress,
  offerEmailSigner,
  signWithEmailAccount,
  withdrawEmailSigner,
} from "../signing";

const key = privateKeyToAccount(generatePrivateKey());
const otherKey = privateKeyToAccount(generatePrivateKey());
const EMAIL = key.address;

// The server's golden vectors, the same ones as in
// src/owner-actions/__tests__/message.test.ts (made by tagit-services
// src/owner-actions/service.ts on 2026-09-10).
const TS = 1757500000000;
const GOLDEN = [
  {
    name: "report with a reason and a note",
    build: () => ownerActionMessage("55", "flag", { reason: "stolen", note: "Taken from my car in Boston" }, TS),
    text: "TAG IT owner action\ntoken: 55\naction: flag\nparams-sha256: 9803284b5d251036736dd13c9b23726d0f652a490dbf451e2f792907d5f8f417\nts: 1757500000000",
  },
  {
    name: "list",
    build: () => ownerActionMessage(55n, "list", { currency: "USD", price: "25.00", empty: "", nil: null }, TS),
    text: "TAG IT owner action\ntoken: 55\naction: list\nparams-sha256: 735af188dbc36e5dc94896db478384f34189f2fa65b0a8e4003038f754b49a58\nts: 1757500000000",
  },
  {
    name: "take off sale",
    build: () => ownerActionMessage("58", "delist", {}, TS),
    text: "TAG IT owner action\ntoken: 58\naction: delist\nparams-sha256: none\nts: 1757500000000",
  },
  {
    name: "retire",
    build: () => ownerActionMessage("58", "recycle", undefined, TS),
    text: "TAG IT owner action\ntoken: 58\naction: recycle\nparams-sha256: none\nts: 1757500000000",
  },
];
const MSG = GOLDEN[0].text;

/** The provider's side: signs whatever text it is handed, as a wallet would. */
const provider = jest.fn(async (text: string): Promise<unknown> => key.signMessage({ message: text }));

let takeBack: () => void = () => undefined;

beforeEach(() => {
  withdrawEmailSigner();
  provider.mockClear();
  provider.mockImplementation(async (text: string) => key.signMessage({ message: text }));
  takeBack = offerEmailSigner(EMAIL, provider);
});

describe("what the email account signs", () => {
  it.each(GOLDEN)("is the server's exact text, byte for byte: $name", async ({ build, text }) => {
    expect(build()).toBe(text);
    const signature = await signWithEmailAccount(EMAIL, build());

    // The provider was handed the golden text itself, once, and nothing else.
    expect(provider).toHaveBeenCalledTimes(1);
    const handed = provider.mock.calls[0][0];
    expect(Buffer.from(handed, "utf8").equals(Buffer.from(text, "utf8"))).toBe(true);
    expect(provider.mock.calls[0]).toHaveLength(1);

    // The server's check passes for the golden text, and only for it.
    expect(signature).toMatch(/^0x[0-9a-f]{130}$/);
    await expect(verifyMessage({ address: EMAIL, message: text, signature })).resolves.toBe(true);
    await expect(verifyMessage({ address: EMAIL, message: text + " ", signature })).resolves.toBe(false);
    await expect(verifyMessage({ address: otherKey.address, message: text, signature })).resolves.toBe(false);
  });

  it("is text the provider reads as text: an owner-action message never looks like raw bytes", () => {
    // The provider's kit treats a text that starts with 0x as bytes. Ours cannot.
    for (const { text } of GOLDEN) expect(text.startsWith("TAG IT owner action\n")).toBe(true);
    expect(isOwnerActionMessage("0x5441472049540a")).toBe(false);
    expect(isOwnerActionMessage("0x" + MSG)).toBe(false);
  });

  it("is the same for an address in any letter case", async () => {
    const signature = await signWithEmailAccount(EMAIL.toLowerCase() as Hex, MSG);
    await expect(verifyMessage({ address: EMAIL, message: MSG, signature })).resolves.toBe(true);
  });
});

describe("text that is not an owner action", () => {
  it.each([
    ["a sign-in challenge", "Sign in to Example\nnonce: 1"],
    ["an owner action with a line added", MSG + "\nextra: 1"],
    ["an action the app does not have", "TAG IT owner action\ntoken: 55\naction: transfer\nparams-sha256: none\nts: 1"],
    ["a send", "TAG IT owner action\ntoken: 55\naction: send\nparams-sha256: none\nts: 1"],
    ["typed data", JSON.stringify({ types: {}, primaryType: "Permit", domain: {}, message: {} })],
    ["raw bytes", "0xdeadbeef"],
    ["nothing", ""],
  ])("is refused before the provider is asked: %s", async (_name, text) => {
    await expect(signWithEmailAccount(EMAIL, text)).rejects.toBeInstanceOf(NotAnOwnerActionError);
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("who can sign", () => {
  it("nobody, when nobody is signed in", async () => {
    takeBack();
    expect(emailSignerAddress()).toBeNull();
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("only the signed-in account: asking for another account signs nothing", async () => {
    await expect(signWithEmailAccount(otherKey.address, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("says which account is signed in, as a full checked address", () => {
    expect(emailSignerAddress()).toBe(EMAIL);
    withdrawEmailSigner();
    offerEmailSigner(EMAIL.toLowerCase(), provider);
    expect(emailSignerAddress()).toBe(EMAIL);
  });

  it("does not accept an offer for something that is not an address", async () => {
    withdrawEmailSigner();
    const back = offerEmailSigner("0x3Ed1…F113", provider);
    expect(emailSignerAddress()).toBeNull();
    back();
    offerEmailSigner("", provider);
    expect(emailSignerAddress()).toBeNull();
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("sign-out", () => {
  it("takes the way to sign away at once", async () => {
    withdrawEmailSigner();
    expect(emailSignerAddress()).toBeNull();
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
    expect(provider).not.toHaveBeenCalled();
  });

  it("an offer that was taken back does not take a newer one with it", async () => {
    const newer = jest.fn(async (text: string): Promise<unknown> => otherKey.signMessage({ message: text }));
    offerEmailSigner(otherKey.address, newer);
    takeBack();
    expect(emailSignerAddress()).toBe(otherKey.address);
    const signature = await signWithEmailAccount(otherKey.address, MSG);
    await expect(verifyMessage({ address: otherKey.address, message: MSG, signature })).resolves.toBe(true);
    expect(provider).not.toHaveBeenCalled();
  });

  it("throws away a signature that arrives after the person signed out", async () => {
    provider.mockImplementation(async (text: string) => {
      const signature = await key.signMessage({ message: text });
      withdrawEmailSigner();
      return signature;
    });
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
  });

  it("throws away a signature that arrives after another person signed in", async () => {
    provider.mockImplementation(async (text: string) => {
      const signature = await key.signMessage({ message: text });
      offerEmailSigner(otherKey.address, provider);
      return signature;
    });
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
  });
});

describe("the same account offered again while the provider is answering", () => {
  it("is still the same account: the signature is kept", async () => {
    // The session file offers again whenever the provider refreshes its own record.
    provider.mockImplementation(async (text: string) => {
      const signature = await key.signMessage({ message: text });
      takeBack();
      offerEmailSigner(EMAIL, provider);
      return signature;
    });
    const signature = await signWithEmailAccount(EMAIL, MSG);
    await expect(verifyMessage({ address: EMAIL, message: MSG, signature })).resolves.toBe(true);
  });

  it("but not across a sign-out, even when the same person signs in again", async () => {
    provider.mockImplementation(async (text: string) => {
      const signature = await key.signMessage({ message: text });
      withdrawEmailSigner();
      offerEmailSigner(EMAIL, provider);
      return signature;
    });
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
  });

  it("and not when the offer was taken back and none came after it", async () => {
    provider.mockImplementation(async (text: string) => {
      const signature = await key.signMessage({ message: text });
      takeBack();
      return signature;
    });
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailAccountNotReadyError);
  });
});

describe("a provider that does not answer", () => {
  afterEach(() => jest.useRealTimers());

  it("is given a bounded time, then the request is given up", async () => {
    jest.useFakeTimers();
    provider.mockImplementation(() => new Promise(() => undefined));
    const asked = signWithEmailAccount(EMAIL, MSG);
    const refused = expect(asked).rejects.toBeInstanceOf(EmailSignatureError);
    await jest.advanceTimersByTimeAsync(PROVIDER_WAIT_MS - 1);
    let settled = false;
    void asked.catch(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await refused;
    expect(PROVIDER_WAIT_MS).toBe(60_000);
  });

  it("an answer that comes after that is never handed out", async () => {
    jest.useFakeTimers();
    let answer: (signature: unknown) => void = () => undefined;
    provider.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    const asked = signWithEmailAccount(EMAIL, MSG);
    const refused = expect(asked).rejects.toBeInstanceOf(EmailSignatureError);
    await jest.advanceTimersByTimeAsync(PROVIDER_WAIT_MS);
    await refused;
    answer(await key.signMessage({ message: MSG }));
    await expect(asked).rejects.toBeInstanceOf(EmailSignatureError);
  });

  it("an answer in time leaves no timer running", async () => {
    jest.useFakeTimers();
    const signature = await signWithEmailAccount(EMAIL, MSG);
    expect(jest.getTimerCount()).toBe(0);
    await expect(verifyMessage({ address: EMAIL, message: MSG, signature })).resolves.toBe(true);
  });
});

describe("what comes back from the provider", () => {
  it("is thrown away when another account signed it", async () => {
    provider.mockImplementation(async (text: string) => otherKey.signMessage({ message: text }));
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailSignatureError);
  });

  it("is thrown away when it is a signature over other text", async () => {
    provider.mockImplementation(async (text: string) => key.signMessage({ message: text + " " }));
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailSignatureError);
    // The same text read as bytes instead of as text is other text too.
    provider.mockImplementation(async () => key.signMessage({ message: { raw: "0x5441" } }));
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailSignatureError);
  });

  it.each([
    ["nothing", undefined],
    ["null", null],
    ["an object", { signature: "0x" + "11".repeat(65) }],
    ["a number", 1],
    ["an empty answer", "0x"],
    ["a short answer", "0x" + "11".repeat(64)],
    ["a long answer", "0x" + "11".repeat(66)],
    ["not hex", "0x" + "zz".repeat(65)],
    ["65 bytes that are no signature", "0x" + "00".repeat(65)],
    ["a transaction id", "0x" + "ab".repeat(32)],
  ])("is thrown away when it is not a signature: %s", async (_name, answer) => {
    provider.mockImplementation(async () => answer);
    await expect(signWithEmailAccount(EMAIL, MSG)).rejects.toBeInstanceOf(EmailSignatureError);
  });

  it("is replaced by our own words when the provider fails: its words are not shown", async () => {
    provider.mockImplementation(async () => {
      throw new Error("embedded_wallet_request_error: shopper@example.com token expired");
    });
    const error = await signWithEmailAccount(EMAIL, MSG).catch((e: Error) => e);
    expect(error).toBeInstanceOf(EmailSignatureError);
    expect((error as Error).message).toBe(
      "We couldn't confirm this with your email account. Nothing was changed. Please try again.",
    );
    expect((error as Error).message).not.toMatch(/embedded|example\.com|token/);
  });
});

describe("the words a person may see", () => {
  it("are plain: no chain, key or provider terms", () => {
    const banned = /\b(nfc|chip|token|wallet|scan|mint|blockchain|on-?chain|crypto|nft|usdc|base sepolia|erc|gas|seed|private key|privy|signature|sign(ed|ing)?\b(?! in))/i;
    for (const error of [new EmailAccountNotReadyError(), new NotAnOwnerActionError(), new EmailSignatureError()]) {
      expect(error.message).not.toMatch(banned);
      expect(error.message.length).toBeGreaterThan(10);
    }
  });
});
