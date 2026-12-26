import { ACCOUNT_COPY } from "../copy";
import { accountsFor, mergeItems, showsAccountMarks } from "../accounts";
import type { AssetSummary } from "../../vault/types";

const PHONE = "0x3Ed1b3e5a1eCe81891Bde8e6821029305eB0F113";
const EMAIL = "0xCBD1B6180F673D0d2a238ea6478F18D48Fd4D868";

const item = (tokenId: string, owner: string): AssetSummary => ({
  tokenId,
  owner,
  stateCode: 4,
  lifecycleState: "CLAIMED",
  timestamp: 1_700_000_000,
});

describe("the accounts shown", () => {
  it("signed out, only this phone shows", () => {
    const accounts = accountsFor(PHONE, null);
    expect(accounts).toEqual([{ kind: "phone", address: PHONE }]);
    expect(accounts.map((a) => ACCOUNT_COPY.label[a.kind])).toEqual(["This phone"]);
    expect(showsAccountMarks(accounts)).toBe(false);
  });

  it("signed in, both show, this phone first", () => {
    const accounts = accountsFor(PHONE, EMAIL);
    expect(accounts).toEqual([
      { kind: "phone", address: PHONE },
      { kind: "email", address: EMAIL },
    ]);
    expect(accounts.map((a) => ACCOUNT_COPY.label[a.kind])).toEqual(["This phone", "Email account"]);
    expect(showsAccountMarks(accounts)).toBe(true);
  });

  it("a person with only an email account has one account", () => {
    expect(accountsFor(null, EMAIL)).toEqual([{ kind: "email", address: EMAIL }]);
    expect(accountsFor(undefined, undefined)).toEqual([]);
  });

  it("counts the same address once, whatever its letter case", () => {
    expect(accountsFor(PHONE, PHONE.toLowerCase())).toEqual([{ kind: "phone", address: PHONE }]);
  });
});

describe("one list of items", () => {
  it("marks each item with the account that holds it, in account order", () => {
    const items = mergeItems([
      { kind: "phone", assets: [item("36", PHONE), item("43", PHONE)] },
      { kind: "email", assets: [item("66", EMAIL), item("67", EMAIL)] },
    ]);
    expect(items.map((i) => [i.tokenId, i.account])).toEqual([
      ["36", "phone"],
      ["43", "phone"],
      ["66", "email"],
      ["67", "email"],
    ]);
    expect(items[2]).toMatchObject(item("66", EMAIL));
  });

  it("lists an item once", () => {
    const items = mergeItems([
      { kind: "phone", assets: [item("66", PHONE)] },
      { kind: "email", assets: [item("66", EMAIL), item("67", EMAIL)] },
    ]);
    expect(items.map((i) => i.tokenId)).toEqual(["66", "67"]);
  });

  it("is empty for a person with no items", () => {
    expect(mergeItems([{ kind: "phone", assets: [] }, { kind: "email", assets: [] }])).toEqual([]);
  });
});
