import { useState, useCallback } from "react";
import { NfcError } from "react-native-nfc-manager";
import { useNfcScan, type NfcStatus } from "./useNfcScan";
import type { SunData } from "../types/nfc";

/**
 * Reading a tag (TAP-T11). This hook only READS: the moment a tag is read the
 * app opens the result screen, and the check runs there (src/tap/check.ts).
 *
 * The phase names are kept from the older, longer pipeline because the scan
 * button is drawn from them; only "idle", "scanning" and "error" occur now.
 */
export type VerifyPhase =
  | "idle"
  | "health-check"
  | "challenging"
  | "scanning"
  | "verifying"
  | "done"
  | "error";

interface UseVerifyResult {
  phase: VerifyPhase;
  /** NFC hardware status */
  nfcStatus: NfcStatus;
  /** A plain sentence when the tag could not be read. */
  error: string | null;
  /** Read one tag. Null when the read was cancelled or failed. */
  startScan: () => Promise<SunData | null>;
  cancel: () => void;
  reset: () => void;
}

export const READ_FAILED = "We couldn't read that tag. Hold the top of your phone on the tag and try again.";

/** True for the ways a read ends that are not a failure: the user stopped it. */
export function isCancelledRead(err: unknown): boolean {
  if (err instanceof NfcError.UserCancel) return true;
  const message = err instanceof Error ? err.message : "";
  return /user ?cancel|cancell?ed|session is invalidated|system resource unavailable/i.test(message);
}

export function useVerify(): UseVerifyResult {
  const { status: nfcStatus, scan, cancel: cancelNfc } = useNfcScan();
  const [phase, setPhase] = useState<VerifyPhase>("idle");
  const [error, setError] = useState<string | null>(null);

  const startScan = useCallback(async (): Promise<SunData | null> => {
    setError(null);
    setPhase("scanning");
    try {
      const sun = await scan();
      setPhase("idle");
      return sun;
    } catch (err) {
      // iOS's own scan sheet rejects with an EMPTY message when the user taps
      // Cancel, and the in-app Cancel ends the read the same way. Neither is a
      // failure, so no error is shown.
      if (isCancelledRead(err)) {
        setPhase("idle");
        return null;
      }
      // Never the error's own text: it is written for developers.
      setError(READ_FAILED);
      setPhase("error");
      return null;
    }
  }, [scan]);

  const cancel = useCallback(() => {
    cancelNfc();
    setPhase("idle");
    setError(null);
  }, [cancelNfc]);

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
  }, []);

  return { phase, nfcStatus, error, startScan, cancel, reset };
}
