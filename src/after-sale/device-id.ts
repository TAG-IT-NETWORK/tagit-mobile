/**
 * This phone, as the one-time link store is told about it (PURE: storage,
 * randomness and hashing are handed in; SEC-RESET-002 section 11, flow A
 * step 1).
 *
 * The app makes 32 random bytes the first time it needs them and keeps them
 * on the phone. What leaves the phone is only their SHA-256, and only to our
 * own servers. It is not made from anything about the phone or the person,
 * and it is no login: it only says "the phone that tapped is the phone that
 * pressed the button".
 *
 * Null is a safe answer: a tap with no phone value is checked as before, and
 * only the brand's own pages cannot be opened from it.
 */
export interface DeviceDeps {
  read: () => Promise<string | null>;
  write: (id: string) => Promise<void>;
  /** 32 random bytes, as 64 lower-case hex characters. */
  random: () => string;
  /** SHA-256 of a text, as lower-case hex. */
  sha256: (text: string) => Promise<string>;
  /** How long a check may wait for this. */
  timeoutMs?: number;
}

const HEX_64 = /^[0-9a-f]{64}$/;
/** A check never waits longer than this for the phone's value. */
export const DEVICE_TIMEOUT_MS = 700;

export function makePhoneValue(deps: DeviceDeps): () => Promise<string | null> {
  let known: Promise<string | null> | null = null;

  const load = async (): Promise<string | null> => {
    let id = await deps.read();
    if (id === null || !HEX_64.test(id)) {
      id = deps.random();
      if (!HEX_64.test(id)) return null;
      // Kept first, used after: a value the phone will not remember would be
      // another phone the next time the app starts.
      await deps.write(id);
    }
    const value = await deps.sha256(id);
    return HEX_64.test(value) ? value : null;
  };

  return () => {
    known ??= load().catch(() => null);
    const mine = known;
    void mine.then((value) => {
      // A failure is not kept: the next check tries again.
      if (value === null && known === mine) known = null;
    });
    return Promise.race([
      mine,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), deps.timeoutMs ?? DEVICE_TIMEOUT_MS)),
    ]);
  };
}
