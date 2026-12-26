import { RESEND_WAIT_MS, isCode, isEmail, normalizeEmail, sessionAddress, sessionEmail, waitLeftMs } from "../rules";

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
