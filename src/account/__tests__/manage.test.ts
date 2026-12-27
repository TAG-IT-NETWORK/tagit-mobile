/**
 * Managing an item with either account (SEC-RESET-002 section 13, flow B):
 * which account holds an item, which address signs for it, which of the
 * sign-in provider's handles is the signed-in person's, and that the way to
 * sign leaves the phone the moment Sign out is pressed.
 */
jest.mock("@react-native-async-storage/async-storage", () => {
  let store: Record<string, string> = {};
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
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

import { accountHolding, addressOf } from "../accounts";
import { ACCOUNT_COPY } from "../copy";
import { beginSignOut, forgetAddress, keepAddress, signOutSettled, signOutStillPending } from "../kept";
import { signingWallet } from "../rules";
import { emailSignerAddress, offerEmailSigner, withdrawEmailSigner } from "../signing";
import { useAccountStore } from "../store";

const PHONE = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113" as const;
const EMAIL = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868" as const;
const STRANGER = "0x1804c8AB1F12E6bbf3894d4083f33e07309d1f38" as const;

describe("which of the person's accounts holds an item", () => {
  it("this phone's, when the holder on record is this phone's address", () => {
    expect(accountHolding(PHONE, PHONE, EMAIL)).toBe("phone");
    expect(accountHolding(PHONE, PHONE, null)).toBe("phone");
  });

  it("the email account, when the holder on record is its address", () => {
    expect(accountHolding(EMAIL, PHONE, EMAIL)).toBe("email");
    expect(accountHolding(EMAIL, null, EMAIL)).toBe("email");
  });

  it("neither, when someone else holds it: there is nothing to manage", () => {
    expect(accountHolding(STRANGER, PHONE, EMAIL)).toBeNull();
    expect(accountHolding(EMAIL, PHONE, null)).toBeNull();
    expect(accountHolding(PHONE, null, EMAIL)).toBeNull();
    expect(accountHolding(EMAIL, null, null)).toBeNull();
  });

  it("compares whole addresses, in any letter case", () => {
    expect(accountHolding(EMAIL.toLowerCase(), PHONE, EMAIL)).toBe("email");
    expect(accountHolding(EMAIL, PHONE, EMAIL.toUpperCase().replace("0X", "0x"))).toBe("email");
    expect(accountHolding(PHONE.toLowerCase(), PHONE, EMAIL)).toBe("phone");
  });

  it("never matches the shortened address our servers show, or no holder at all", () => {
    const shortened = `${EMAIL.slice(0, 6)}…${EMAIL.slice(-4)}`;
    expect(accountHolding(shortened, PHONE, EMAIL)).toBeNull();
    // Not even when an account's own address were kept shortened by mistake.
    expect(accountHolding(shortened, PHONE, shortened)).toBeNull();
    expect(accountHolding("", PHONE, EMAIL)).toBeNull();
    expect(accountHolding("", "", "")).toBeNull();
    expect(accountHolding(null, null, null)).toBeNull();
    expect(accountHolding(undefined, undefined, undefined)).toBeNull();
    expect(accountHolding(EMAIL + "00", PHONE, EMAIL + "00")).toBeNull();
  });

  it("asks this phone's account first when both carry the same address", () => {
    expect(accountHolding(PHONE, PHONE, PHONE)).toBe("phone");
  });
});

describe("the address that signs for an account", () => {
  it("is that account's own address", () => {
    expect(addressOf("phone", PHONE, EMAIL)).toBe(PHONE);
    expect(addressOf("email", PHONE, EMAIL)).toBe(EMAIL);
  });

  it("is never the other account's address", () => {
    expect(addressOf("email", PHONE, null)).toBeNull();
    expect(addressOf("phone", null, EMAIL)).toBeNull();
  });

  it("is nothing for an account the app does not have, or an address that is not one", () => {
    expect(addressOf("card" as "email", PHONE, EMAIL)).toBeNull();
    expect(addressOf("email", PHONE, "0xCBD1…D868")).toBeNull();
    expect(addressOf("phone", "", EMAIL)).toBeNull();
  });
});

describe("the provider's handle that may sign", () => {
  const first = { address: EMAIL, walletIndex: 0 };
  const second = { address: STRANGER, walletIndex: 1 };

  it("is the one for the session's own address", () => {
    expect(signingWallet(true, EMAIL, [first, second])).toBe(first);
    expect(signingWallet(true, STRANGER, [first, second])).toBe(second);
    expect(signingWallet(true, EMAIL, [second, first])).toBe(first);
  });

  it("is never just the first one listed", () => {
    expect(signingWallet(true, PHONE, [first, second])).toBeNull();
    expect(signingWallet(true, PHONE, [first])).toBeNull();
  });

  it("is none when nobody is signed in, even with handles listed", () => {
    expect(signingWallet(false, EMAIL, [first, second])).toBeNull();
  });

  it("is none when the session has no account yet, or the provider lists none", () => {
    expect(signingWallet(true, null, [first])).toBeNull();
    expect(signingWallet(true, EMAIL, [])).toBeNull();
    expect(signingWallet(true, EMAIL, null)).toBeNull();
    expect(signingWallet(true, EMAIL, undefined)).toBeNull();
  });

  it("matches in any letter case, and skips entries that are not handles", () => {
    const lower = { address: EMAIL.toLowerCase() };
    expect(signingWallet(true, EMAIL, [lower])).toBe(lower);
    const broken = [null, { address: 5 }, {}, first] as unknown as Array<{ address: string }>;
    expect(signingWallet(true, EMAIL, broken)).toBe(first);
  });
});

describe("sign-out and the way to sign", () => {
  const provider = async () => "0x";

  beforeEach(() => {
    withdrawEmailSigner();
    useAccountStore.setState({ address: null, signOutPending: false });
  });

  it("pressing Sign out takes the way to sign away at once, before the provider confirms anything", () => {
    keepAddress(EMAIL);
    offerEmailSigner(EMAIL, provider);
    expect(emailSignerAddress()).toBe(EMAIL);

    beginSignOut();
    expect(emailSignerAddress()).toBeNull();
    expect(useAccountStore.getState().address).toBeNull();
    expect(useAccountStore.getState().signOutPending).toBe(true);
    signOutSettled();
    expect(emailSignerAddress()).toBeNull();
  });

  it("it leaves whenever the kept address leaves, and also when no address was kept", () => {
    keepAddress(EMAIL);
    offerEmailSigner(EMAIL, provider);
    forgetAddress();
    expect(emailSignerAddress()).toBeNull();

    // No kept address (the session had not carried one yet): still withdrawn.
    offerEmailSigner(EMAIL, provider);
    expect(useAccountStore.getState().address).toBeNull();
    forgetAddress();
    expect(emailSignerAddress()).toBeNull();
  });

  it("a new sign-in that fails while a sign-out was waiting leaves things as after Sign out", () => {
    // While the code was being checked the old session showed through:
    // its address was kept again and its way to sign offered again.
    beginSignOut();
    signOutSettled();
    keepAddress(EMAIL);
    offerEmailSigner(EMAIL, provider);

    signOutStillPending();
    expect(emailSignerAddress()).toBeNull();
    expect(useAccountStore.getState()).toMatchObject({ address: null, signOutPending: true });
  });

  it("keeping an address does not by itself bring a way to sign", () => {
    keepAddress(EMAIL);
    expect(emailSignerAddress()).toBeNull();
  });
});

describe("the words for managing with the email account", () => {
  it("are plain", () => {
    expect(ACCOUNT_COPY.manage.signInFirst).toBe("Sign in with your email to manage this item.");
    expect(ACCOUNT_COPY.manage.signedWith).toBe("This is confirmed with your email account.");
  });
});
