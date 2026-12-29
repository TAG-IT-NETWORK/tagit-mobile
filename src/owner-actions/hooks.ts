/**
 * React seams for owner actions.
 *   useOwnerAction()                 sign (phone unlock) → POST → result, by
 *                                    the account that holds the item
 *   useClearRequest()                ask the brand to clear a report: the
 *                                    same door, a longer text, and a tap
 *   useOwnerActionsFeed(token, owner) this owner's actions + pending recycle
 *                                    + how their request to clear stands
 *   useSaleState(token)              listed / not listed
 */
import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  fetchOwnerActions,
  fetchSaleState,
  submitClearRequest,
  submitOwnerAction,
  type ClearRequestView,
  type OwnerActionView,
} from "./api";
import { performClearRequest, type ClearRequestInput, type ClearRequestOutcome } from "./clear-request";
import { performOwnerAction, type OwnerActionInput } from "./run";
import type { SaleState } from "./rules";
import { signOwnerActionMessage } from "../wallet/sign-message";

export type OwnerActionPhase = "idle" | "signing" | "submitting" | "done" | "error";

// How often the confirm screen has been left: closed, or another tab or screen
// came in front of it (a tab keeps its screens alive, so "closed" alone is not
// enough). A request belongs to the visit it was made in. When that visit is
// over, the signer drops a request that has not reached the phone's prompt
// yet, also when the person has come back in the meantime.
function useTimesLeft(): MutableRefObject<number> {
  const timesLeft = useRef(0);
  useFocusEffect(
    useCallback(
      () => () => {
        timesLeft.current += 1;
      },
      [],
    ),
  );
  return timesLeft;
}

// The screen still exists, so what comes back can be shown on it.
export function useStillOnScreen(): MutableRefObject<boolean> {
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);
  return onScreen;
}

export function useOwnerAction() {
  const [phase, setPhase] = useState<OwnerActionPhase>("idle");
  const [result, setResult] = useState<OwnerActionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timesLeft = useTimesLeft();

  const run = useCallback(
    async (input: OwnerActionInput) => {
      if (phase === "signing" || phase === "submitting") return; // ignore a second tap
      setError(null);
      const visit = timesLeft.current;
      // The order (sign, then send, and no send without a signature) is in
      // ./run, with tests. This only joins it to the real signer and sender.
      const outcome = await performOwnerAction(input, {
        sign: signOwnerActionMessage,
        submit: submitOwnerAction,
        now: Date.now,
        onPhase: setPhase,
        stillWanted: () => timesLeft.current === visit,
      });
      if (outcome.ok) {
        setResult(outcome.view);
        setPhase("done");
      } else {
        setError(outcome.error);
        setPhase("error");
      }
    },
    [phase, timesLeft],
  );

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setResult(null);
  }, []);

  return { phase, result, error, run, reset };
}

/** Null while one is already on its way. The order is in ./clear-request, with tests. */
export function useClearRequest() {
  const [busy, setBusy] = useState<"signing" | "submitting" | null>(null);
  const running = useRef(false);
  const timesLeft = useTimesLeft();

  const ask = useCallback(
    async (input: ClearRequestInput): Promise<ClearRequestOutcome | null> => {
      if (running.current) return null;
      running.current = true;
      const visit = timesLeft.current;
      try {
        return await performClearRequest(input, {
          sign: signOwnerActionMessage,
          submit: submitClearRequest,
          now: Date.now,
          onPhase: setBusy,
          stillWanted: () => timesLeft.current === visit,
        });
      } finally {
        running.current = false;
        setBusy(null);
      }
    },
    [timesLeft],
  );
  return { busy, ask };
}

export function useOwnerActionsFeed(tokenId: string, owner: string | null) {
  const [actions, setActions] = useState<OwnerActionView[]>([]);
  // Undefined until the server has said: nothing is offered on a guess.
  const [clearRequest, setClearRequest] = useState<ClearRequestView | null | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(async () => {
    if (!owner) {
      setActions([]);
      setClearRequest(undefined);
      setLoaded(true);
      return;
    }
    try {
      const feed = await fetchOwnerActions(tokenId, owner);
      setActions(feed.actions);
      setClearRequest(feed.clearRequest);
    } catch {
      setActions([]); // feed is decoration; the buttons still work
      setClearRequest(undefined);
    } finally {
      setLoaded(true);
    }
  }, [tokenId, owner]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const pendingRecycle = actions.find((a) => a.action === "recycle" && a.status === "scheduled") ?? null;
  return { actions, clearRequest, pendingRecycle, loaded, reload };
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
