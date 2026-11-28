/** Client-side challenge for freshness proof */
export interface Challenge {
  nonce: string;
  timestamp: string;
  deviceId: string;
}

/** Persisted scan history record */
export interface ScanRecord {
  id: string;
  timestamp: string;
  tokenId: number;
  verified: boolean;
  lifecycleState: string;
  chainName: string;
  elapsedMs: number;
  /** The verdict as it was shown (TAP-T11). Absent on lines saved by an older build. */
  headline?: string;
  tone?: "ok" | "warn" | "bad" | "neutral";
  productName?: string | null;
  /** Older builds saved a value made on the phone here. No longer written or shown. */
  challenge?: Challenge;
  sunData: {
    uid: string;
    ctr: string;
    cmac: string;
  } | null;
}
