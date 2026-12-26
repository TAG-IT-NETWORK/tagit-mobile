import {
  RESEND_WAIT_MS,
  codeAccepted,
  isCode,
  isEmail,
  keptAddressStep,
  normalizeEmail,
  sessionAddress,
  sessionEmail,
  waitLeftMs,
  type SessionView,
} from "../rules";

const EMAIL_ACCOUNT = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868";

const wallet = (over: Record<string, unknown> = {}) => ({
  type: "wallet",
  wallet_client_type: "privy",
  chain_type: "ethereum",
  wallet_index: 0,
  address: EMAIL_ACCOUNT,
  ...over,
});

describe("email and code shapes", () => {
  it("files an email trimmed and in lower case", () => {
    expect(normalizeEmail("  Shopper@Example.COM ")).toBe("shopper@example.com");
  });

  it("takes an email and refuses other text", () => {
    expect(isEmail("shopper@example.com")).toBe(true);
    for (const bad of ["", "shopper", "shopper@", "@example.com", "a b@example.com", "shopper@example", "a@b.c"]) {
      expect(isEmail(bad)).toBe(false);
    }
    expect(isEmail(`${"a".repeat(250)}@example.com`)).toBe(false);
  });

  it("takes six digits as a code and nothing else", () => {
    expect(isCode("123456")).toBe(true);
    for (const bad of ["", "12345", "1234567", "12345a", "123 456", "１２３４５６"]) expect(isCode(bad)).toBe(false);
  });
});

describe("one code request per 30 seconds", () => {
  it("has no wait before the first request", () => {
    expect(waitLeftMs(null, 1_000)).toBe(0);
  });

  it("counts down from the last request and never goes below zero", () => {
    expect(RESEND_WAIT_MS).toBe(30_000);
    expect(waitLeftMs(1_000, 1_000)).toBe(30_000);
    expect(waitLeftMs(1_000, 21_000)).toBe(10_000);
    expect(waitLeftMs(1_000, 31_000)).toBe(0);
    expect(waitLeftMs(1_000, 99_000)).toBe(0);
  });
});

describe("what is read from a signed-in session", () => {
  it("reads the email the person signed in with", () => {
    expect(sessionEmail({ linked_accounts: [wallet(), { type: "email", address: "shopper@example.com" }] })).toBe(
      "shopper@example.com",
    );
    expect(sessionEmail({ linked_accounts: [wallet()] })).toBeNull();
    expect(sessionEmail(null)).toBeNull();
  });

  it("reads the email account's address, checksummed", () => {
    expect(sessionAddress({ linked_accounts: [wallet({ address: EMAIL_ACCOUNT.toLowerCase() })] })).toBe(EMAIL_ACCOUNT);
  });

  it("takes the first account made when a person has several", () => {
    const second = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113";
    const user = { linked_accounts: [wallet({ wallet_index: 1, address: second }), wallet({ wallet_index: 0 })] };
    expect(sessionAddress(user)).toBe(EMAIL_ACCOUNT);
  });

  it("ignores accounts that are not the provider's own, and other networks", () => {
    const user = {
      linked_accounts: [
        wallet({ wallet_client_type: "metamask" }),
        wallet({ chain_type: "solana", address: "So11111111111111111111111111111111111111112" }),
        { type: "email", address: "shopper@example.com" },
      ],
    };
    expect(sessionAddress(user)).toBeNull();
  });

  it("gives nothing for a session without an account, or with a value that is not an address", () => {
    expect(sessionAddress(null)).toBeNull();
    expect(sessionAddress({})).toBeNull();
    expect(sessionAddress({ linked_accounts: [] })).toBeNull();
    expect(sessionAddress({ linked_accounts: [wallet({ address: "0x1234" })] })).toBeNull();
    expect(sessionAddress({ linked_accounts: [wallet({ address: 42 })] })).toBeNull();
  });
});

describe("what counts as the provider taking the code", () => {
  it("is a user record, and nothing else", () => {
    expect(codeAccepted({ id: "did:privy:abc", linked_accounts: [] })).toBe(true);
    for (const no of [undefined, null, false, true, "", "ok", 0, 1]) expect(codeAccepted(no)).toBe(false);
  });
});

describe("what happens to the kept address, for each state of the session", () => {
  const view = (over: Partial<SessionView>): SessionView => ({
    ready: true,
    hasUser: false,
    address: null,
    hasError: false,
    signOutPending: false,
    ...over,
  });

  it("touches nothing until the provider has loaded", () => {
    expect(keptAddressStep(view({ ready: false }))).toEqual({ do: "wait" });
    expect(keptAddressStep(view({ ready: false, hasError: true }))).toEqual({ do: "wait" });
    expect(keptAddressStep(view({ ready: false, hasUser: true, address: EMAIL_ACCOUNT }))).toEqual({ do: "wait" });
  });

  it("keeps the signed-in person's address", () => {
    expect(keptAddressStep(view({ hasUser: true, address: EMAIL_ACCOUNT }))).toEqual({ do: "set", address: EMAIL_ACCOUNT });
  });

  it("keeps no address for a signed-in person who has no account yet, so nobody else's can show", () => {
    expect(keptAddressStep(view({ hasUser: true }))).toEqual({ do: "forget", signedOut: false });
    expect(keptAddressStep(view({ hasUser: true, hasError: true }))).toEqual({ do: "forget", signedOut: false });
  });

  it("keeps the address when the provider cannot be reached, so My items still opens", () => {
    expect(keptAddressStep(view({ hasError: true }))).toEqual({ do: "keep" });
  });

  it("forgets the address once the person is signed out for certain", () => {
    expect(keptAddressStep(view({}))).toEqual({ do: "forget", signedOut: true });
    expect(keptAddressStep(view({ signOutPending: true }))).toEqual({ do: "forget", signedOut: true });
  });

  it("ends a session that comes back after Sign out was pressed, and never keeps its address", () => {
    expect(keptAddressStep(view({ hasUser: true, address: EMAIL_ACCOUNT, signOutPending: true }))).toEqual({ do: "endSession" });
    expect(keptAddressStep(view({ hasUser: true, signOutPending: true }))).toEqual({ do: "endSession" });
  });

  it("waits, with Sign out pressed and the provider unreachable", () => {
    expect(keptAddressStep(view({ hasError: true, signOutPending: true }))).toEqual({ do: "keep" });
  });
});
