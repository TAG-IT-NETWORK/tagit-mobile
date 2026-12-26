/**
 * My items for the email account is the same public read by address as for
 * any owner, and what goes to our servers is the address: never the email.
 */
jest.mock("@react-native-async-storage/async-storage", () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        store[k] = v;
      }),
      removeItem: jest.fn(async (k: string) => {
        delete store[k];
      }),
    },
  };
});

import { useVaultStore } from "../../vault/store";
import { accountsFor, mergeItems } from "../accounts";

const PHONE = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113";
const EMAIL_ACCOUNT = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868";
const SHOPPER_EMAIL = "shopper@example.com";

const row = (tokenId: string, owner: string) => ({
  tokenId,
  owner,
  stateCode: 4,
  lifecycleState: "CLAIMED",
  timestamp: 1_700_000_000,
});

describe("loading both accounts' items", () => {
  const calls: Array<{ url: string; init: RequestInit | undefined }> = [];

  beforeEach(() => {
    calls.length = 0;
    useVaultStore.setState({ byOwner: {}, refreshing: {}, errors: {} });
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, init });
      const owner = url.includes(EMAIL_ACCOUNT) ? EMAIL_ACCOUNT : PHONE;
      const assets = owner === EMAIL_ACCOUNT ? [row("66", owner), row("67", owner)] : [row("36", owner)];
      return new Response(JSON.stringify({ chainId: 84532, owner, count: assets.length, assets }), {
        status: 200,
        headers: { "content-type": "application/json", etag: 'W/"1"' },
      });
    }) as unknown as typeof fetch;
  });

  it("asks once per account, by address, and lists every item with its account", async () => {
    const accounts = accountsFor(PHONE, EMAIL_ACCOUNT);
    for (const account of accounts) await useVaultStore.getState().refresh(account.address);

    expect(calls).toHaveLength(2);
    expect(calls[0].url).toContain(`owner=${PHONE}`);
    expect(calls[1].url).toContain(`owner=${EMAIL_ACCOUNT}`);

    const items = mergeItems(
      accounts.map((account) => ({ kind: account.kind, assets: useVaultStore.getState().getCached(account.address) })),
    );
    expect(items.map((i) => [i.tokenId, i.account])).toEqual([
      ["36", "phone"],
      ["66", "email"],
      ["67", "email"],
    ]);
  });

  it("sends no email: not in the address, the headers or the body", async () => {
    for (const account of accountsFor(PHONE, EMAIL_ACCOUNT)) await useVaultStore.getState().refresh(account.address);

    for (const { url, init } of calls) {
      const sent = `${url} ${JSON.stringify(init?.headers ?? {})} ${String(init?.body ?? "")}`;
      expect(sent).not.toContain("@");
      expect(sent.toLowerCase()).not.toContain("%40");
      expect(sent).not.toContain(SHOPPER_EMAIL);
      expect(sent.toLowerCase()).not.toContain("email");
    }
  });
});
