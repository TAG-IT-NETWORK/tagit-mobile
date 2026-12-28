/**
 * React seams for owner actions.
 *   useOwnerAction()                 sign (phone unlock) → POST → result, by
 *                                    the account that holds the item
 *   useOwnerActionsFeed(token, owner) this owner's actions + pending recycle
 *   useSaleState(token)              listed / not listed
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchOwnerActions, fetchSaleState, submitOwnerAction, type OwnerActionView } from "./api";
import { performOwnerAction, type OwnerActionInput } from "./run";
import type { SaleState } from "./rules";
import { signOwnerActionMessage } from "../wallet/sign-message";

export type OwnerActionPhase = "idle" | "signing" | "submitting" | "done" | "error";

export function useOwnerAction() {
  const [phase, setPhase] = useState<OwnerActionPhase>("idle");
  const [result, setResult] = useState<OwnerActionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The confirm screen is on screen. Once it is gone, a request that has not
  // reached the phone's prompt yet is dropped by the signer.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  const run = useCallback(
    async (input: OwnerActionInput) => {
      if (phase === "signing" || phase === "submitting") return; // ignore a second tap
      setError(null);
      // The order (sign, then send, and no send without a signature) is in
      // ./run, with tests. This only joins it to the real signer and sender.
      const outcome = await performOwnerAction(input, {
        sign: signOwnerActionMessage,
        submit: submitOwnerAction,
        now: Date.now,
        onPhase: setPhase,
        stillWanted: () => onScreen.current,
      });
      if (outcome.ok) {
        setResult(outcome.view);
        setPhase("done");
      } else {
        setError(outcome.error);
        setPhase("error");
      }
    },
    [phase],
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setResult(null);
  }, []);

  return { phase, result, error, run, reset };
}

export function useOwnerActionsFeed(tokenId: string, owner: string | null) {
  const [actions, setActions] = useState<OwnerActionView[]>([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!owner) {
      setActions([]);
      setLoaded(true);
      return;
    }
    try {
      setActions(await fetchOwnerActions(tokenId, owner));
    } catch {
      setActions([]); // feed is decoration; the buttons still work
    } finally {
      setLoaded(true);
    }
  }, [tokenId, owner]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const pendingRecycle = actions.find((a) => a.action === "recycle" && a.status === "scheduled") ?? null;
  return { actions, pendingRecycle, loaded, reload };
}

export function useSaleState(tokenId: string) {
  const [saleState, setSaleState] = useState<SaleState>("unknown");
  const [display, setDisplay] = useState<string | undefined>(undefined);

  const reload = useCallback(async () => {
    try {
      const r = await fetchSaleState(tokenId);
      setSaleState(r.saleState);
      setDisplay(r.display);
    } catch {
      setSaleState("unknown");
    }
  }, [tokenId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { saleState, display, reload };
}
