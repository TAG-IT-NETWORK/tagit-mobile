/**
 * Client for the public owner-actions rail on tagit-services:
 *   GET  /api/v1/assets/:tokenId/owner-actions?owner=0x…   → this owner's actions
 *   POST /api/v1/assets/:tokenId/owner-actions              → submit a signed action
 *   GET  /api/v1/assets/:tokenId/price                      → listing state (404 = not listed)
 * No API key: the proof is the owner's signature, verified server-side
 * together with ownerOf on-chain.
 */
import { API_URL } from "../config/env";
import { CLEAR_REASONS, REQUEST_CLEAR, type ClearReason, type OwnerActionKind, type OwnerActionParams } from "./message";
import type { SaleState } from "./rules";

export interface OwnerActionView {
  id: number;
  tokenId: string;
  action: OwnerActionKind;
  /** executed | scheduled | cancelled | failed */
  status: string;
  params: Record<string, unknown>;
  executeAt: string | null;
  executedAt: string | null;
  txHash: string | null;
  error: string | null;
  createdAt: string;
}

/** How the owner's latest request to clear a report stands. */
export interface ClearRequestView {
  reason: ClearReason;
  /** "closed": it no longer applied, e.g. the item was reported again. */
  status: "open" | "cleared" | "declined" | "closed";
  createdAt: string;
  decidedAt: string | null;
}

export interface OwnerFeed {
  actions: OwnerActionView[];
  /** Null: never asked. Undefined: the server did not say, so nothing is known. */
  clearRequest: ClearRequestView | null | undefined;
}

const CLEAR_STATUSES = ["open", "cleared", "declined", "closed"] as const;

/** Read strictly: an answer that is not understood is "not known", never "never asked". */
export function readClearRequest(value: unknown): ClearRequestView | null | undefined {
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const v = value as Record<string, unknown>;
  const reason = CLEAR_REASONS.find((r) => r === v.reason);
  const status = CLEAR_STATUSES.find((s) => s === v.status);
  if (reason === undefined || status === undefined || typeof v.createdAt !== "string") return undefined;
  return { reason, status, createdAt: v.createdAt, decidedAt: typeof v.decidedAt === "string" ? v.decidedAt : null };
}

export class OwnerActionsApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "OwnerActionsApiError";
  }
}

async function errorFrom(res: Response): Promise<OwnerActionsApiError> {
  let message = `HTTP ${res.status}`;
  try {
    const body = (await res.json()) as { error?: unknown; message?: unknown };
    const err = body.error;
    if (typeof err === "string") message = err;
    else if (err && typeof err === "object" && typeof (err as { message?: unknown }).message === "string") {
      message = (err as { message: string }).message;
    } else if (typeof body.message === "string") message = body.message;
  } catch {
    /* non-JSON body */
  }
  return new OwnerActionsApiError(message, res.status);
}

export async function fetchOwnerActions(tokenId: string, owner: string): Promise<OwnerFeed> {
  const res = await fetch(`${API_URL}/api/v1/assets/${tokenId}/owner-actions?owner=${owner}`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw await errorFrom(res);
  const body = (await res.json()) as { actions?: OwnerActionView[]; clearRequest?: unknown; restricted?: unknown };
  return {
    actions: Array.isArray(body.actions) ? body.actions : [],
    // For an item its owner keeps private this public answer says nothing at
    // all. Its owner can still ask: the server refuses a second open request.
    clearRequest: body.restricted === true ? null : readClearRequest(body.clearRequest),
  };
}

export interface SubmitOwnerActionRequest {
  tokenId: string;
  action: OwnerActionKind;
  params: OwnerActionParams;
  owner: string;
  signature: string;
  timestamp: number;
}

export async function submitOwnerAction(req: SubmitOwnerActionRequest): Promise<OwnerActionView> {
  const res = await fetch(`${API_URL}/api/v1/assets/${req.tokenId}/owner-actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      action: req.action,
      params: req.params,
      owner: req.owner,
      signature: req.signature,
      timestamp: req.timestamp,
      source: "app",
    }),
  });
  if (!res.ok) throw await errorFrom(res);
  const body = (await res.json()) as { action: OwnerActionView };
  return body.action;
}

export interface SubmitClearRequest {
  tokenId: string;
  reason: ClearReason;
  owner: string;
  signature: string;
  timestamp: number;
  /** The tap of the item's tag, as the phone read it. The server checks it itself. */
  picc: string;
  cmac: string;
  /** This phone's value, the same one the tap was checked with. */
  device: string;
}

/** Send a signed request to clear a report. The server changes nothing on it but its own list. */
export async function submitClearRequest(req: SubmitClearRequest): Promise<ClearRequestView> {
  const res = await fetch(`${API_URL}/api/v1/assets/${req.tokenId}/owner-actions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      action: REQUEST_CLEAR,
      params: { reason: req.reason },
      owner: req.owner,
      signature: req.signature,
      timestamp: req.timestamp,
      source: "app",
      picc: req.picc,
      cmac: req.cmac,
      device: req.device,
    }),
  });
  if (!res.ok) throw await errorFrom(res);
  const view = readClearRequest(((await res.json()) as { clearRequest?: unknown }).clearRequest);
  if (!view) throw new OwnerActionsApiError("not understood", 502);
  return view;
}

/** Listing state from the public price endpoint (404 = not listed). */
export async function fetchSaleState(tokenId: string): Promise<{ saleState: SaleState; display?: string }> {
  const res = await fetch(`${API_URL}/api/v1/assets/${tokenId}/price`, { headers: { Accept: "application/json" } });
  if (res.status === 404) return { saleState: "not-listed" };
  if (!res.ok) return { saleState: "unknown" };
  const body = (await res.json()) as { saleState?: string; display?: string };
  return { saleState: body.saleState === "listed" ? "listed" : "not-listed", display: body.display };
}
