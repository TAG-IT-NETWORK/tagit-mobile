import { createHash } from "crypto";
import { makePhoneValue, type DeviceDeps } from "../device-id";

const ID = "0123456789abcdef".repeat(4);
const sha = (text: string) => createHash("sha256").update(text).digest("hex");

function phone(over: Partial<DeviceDeps> = {}, kept: string | null = null) {
  const store = { id: kept };
  const deps: DeviceDeps = {
    read: jest.fn(async () => store.id),
    write: jest.fn(async (id: string) => void (store.id = id)),
    random: jest.fn(() => ID),
    sha256: jest.fn(async (text: string) => sha(text)),
    ...over,
  };
  return { deps, store, value: makePhoneValue(deps) };
}

describe("this phone's value", () => {
  it("is the hash of a random id made once and kept; the id itself is never handed out", async () => {
    const { deps, store, value } = phone();
    expect(await value()).toBe(sha(ID));
    expect(store.id).toBe(ID);
    expect(await value()).not.toBe(ID);
    expect(deps.random).toHaveBeenCalledTimes(1);
  });

  it("is the same after the app starts again", async () => {
    const { deps, value } = phone({}, "f".repeat(64));
    expect(await value()).toBe(sha("f".repeat(64)));
    expect(deps.random).not.toHaveBeenCalled();
    expect(deps.write).not.toHaveBeenCalled();
  });

  it("is made once when two checks ask at the same moment", async () => {
    const { deps, value } = phone();
    const [a, b] = await Promise.all([value(), value()]);
    expect(a).toBe(b);
    expect(deps.write).toHaveBeenCalledTimes(1);
  });

  it("replaces a kept value that is not one", async () => {
    const { store, value } = phone({}, "broken");
    expect(await value()).toBe(sha(ID));
    expect(store.id).toBe(ID);
  });

  it.each<[string, Partial<DeviceDeps>]>([
    ["storage cannot be read", { read: async () => Promise.reject(new Error("x")) }],
    ["the id cannot be kept", { write: async () => Promise.reject(new Error("x")) }],
    ["there is no randomness", { random: () => { throw new Error("x"); } }],
    ["the random value is not one", { random: () => "00" }],
    ["it cannot be hashed", { sha256: async () => Promise.reject(new Error("x")) }],
  ])("is none when %s, and is tried again next time", async (_what, over) => {
    const { deps, value } = phone(over);
    expect(await value()).toBeNull();
    Object.assign(deps, phone().deps);
    expect(await value()).toBe(sha(ID));
  });

  it("never holds a check up for long", async () => {
    const { value } = phone({ read: () => new Promise(() => {}), timeoutMs: 10 });
    expect(await value()).toBeNull();
  });
});
