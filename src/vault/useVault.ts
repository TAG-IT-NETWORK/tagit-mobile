/**
 * Vault data hooks.
 *
 * META-T38: the owned-assets list is cache-first — useOwnedAssets renders
 * instantly from the persisted per-owner vault store (zustand + AsyncStorage)
 * and reconciles with a background conditional refetch (If-None-Match with
 * the stored weak ETag; 304 = cache kept). Refetch triggers: mount/owner
 * change, app foreground, and the screen's own focus/pull-to-refresh calls.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { AppState } from "react-native";
import { fetchAssetDetail, fetchAssetHistory } from "../services/assets";
import { SeenAnswers, knownItem } from "./loaded";
import { useVaultStore, ownerKey } from "./store";
import type { AssetSummary, AssetDetail, ProvenanceEvent } from "./types";

const EMPTY_ASSETS: AssetSummary[] = [];

interface ListState {
  assets: AssetSummary[];
  /** Initial load only: a refetch is in flight and there is no cache yet. */
  loading: boolean;
  /** Any refetch in flight (drives pull-to-refresh spinners). */
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

/**
 * The assets owned by `owner` — instantly from cache, refreshed in the
 * background. No-op (empty) when owner is null.
 */
export function useOwnedAssets(owner: string | null): ListState {
  const key = owner ? ownerKey(owner) : null;
  const assets = useVaultStore((s) => (key ? (s.byOwner[key]?.assets ?? EMPTY_ASSETS) : EMPTY_ASSETS));
  const hasCache = useVaultStore((s) => (key ? s.byOwner[key] !== undefined : false));
  const refreshing = useVaultStore((s) => (key ? (s.refreshing[key] ?? false) : false));
  const error = useVaultStore((s) => (key ? (s.errors[key] ?? null) : null));
  const storeRefresh = useVaultStore((s) => s.refresh);

  const refresh = useCallback(() => {
    if (owner) void storeRefresh(owner);
  }, [owner, storeRefresh]);

  // Background refetch on mount / owner change (cache renders meanwhile).
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Refetch when the app returns to the foreground — the vault may have
  // changed while backgrounded (transfer landed, purchase settled).
  const appStateRef = useRef(AppState.currentState);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      const prev = appStateRef.current;
      appStateRef.current = next;
      if (next === "active" && prev !== "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return {
    assets,
    loading: refreshing && !hasCache,
    refreshing,
    error,
    refresh,
  };
}

interface DetailState {
  /** This visit's answer. Only this one may decide what a person can do. */
  asset: AssetDetail | null;
  /** The same, or until it is here the answer of an earlier visit: to show, never to decide. */
  seen: AssetDetail | null;
  /** This visit's answer is on its way. */
  loading: boolean;
  error: string | null;
  /** Ask again, after an error. */
  retry: () => void;
}

// Answers of this session: an item opened again shows at once, and is asked
// for again behind it.
const seenDetails = new SeenAnswers<AssetDetail>();
const seenHistories = new SeenAnswers<ProvenanceEvent[]>();

interface Visit<T> {
  tokenId: string;
  answer: T | null;
  error: string | null;
  asking: boolean;
}

/** One item's answer, for this visit, and what an earlier one left. Never another item's. */
function useAnswer<T>(
  tokenId: string,
  kept: SeenAnswers<T>,
  ask: (tokenId: string, after: number | undefined) => Promise<T>,
  refresh: number | undefined,
): { answer: T | null; seen: T | null; error: string | null; asking: boolean; retry: () => void } {
  const [visit, setVisit] = useState<Visit<T> | null>(null);
  const [tries, setTries] = useState(0);
  const retry = useCallback(() => setTries((n) => n + 1), []);

  useEffect(() => {
    // No token (e.g. Ask opened standalone): nothing to load.
    if (!tokenId) return;
    let cancelled = false;
    const { request, after } = kept.ask(tokenId, refresh);
    setVisit({ tokenId, answer: null, error: null, asking: true });
    ask(tokenId, after).then(
      (answer) => {
        // Kept even when the page is gone: it is there for the next visit.
        kept.keep(tokenId, answer, request);
        if (!cancelled) setVisit({ tokenId, answer, error: null, asking: false });
      },
      (e) => {
        const error = e instanceof Error ? e.message : "Failed to load asset";
        if (!cancelled) setVisit({ tokenId, answer: null, error, asking: false });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [tokenId, refresh, tries, kept, ask]);

  if (!tokenId) return { answer: null, seen: null, error: null, asking: false, retry };
  const own = visit?.tokenId === tokenId ? visit : null;
  const answer = own?.answer ?? null;
  return {
    answer,
    seen: answer ?? kept.get(tokenId, refresh),
    error: own?.error ?? null,
    asking: own?.asking ?? true,
    retry,
  };
}

/** One item's details, without its history. */
export function useAssetDetail(tokenId: string, refresh?: number): DetailState {
  const { answer, seen, error, asking, retry } = useAnswer(tokenId, seenDetails, fetchAssetDetail, refresh);
  return { asset: answer, seen, loading: asking, error, retry };
}

/** One item's history, on its own: it takes seconds, and no page waits for it. */
export function useAssetHistory(
  tokenId: string,
  refresh?: number,
): { events: ProvenanceEvent[] | null; loading: boolean; failed: boolean; retry: () => void } {
  const { seen, error, asking, retry } = useAnswer(tokenId, seenHistories, fetchAssetHistory, refresh);
  return { events: seen, loading: asking && seen === null, failed: error !== null && seen === null, retry };
}

/** The item as My items last showed it: something to open its page with. */
export function useKnownItem(tokenId: string): AssetSummary | null {
  return useVaultStore((s) => knownItem(s.byOwner, tokenId));
}
