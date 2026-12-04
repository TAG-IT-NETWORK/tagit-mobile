/**
 * Ask conversations, one per item (PURE: no React Native, unit-tested).
 *
 * Every conversation is about one item, or is the general one. Before, every
 * question shared one thread, so the answers for item A were sent along with
 * a question about item B, and the Ask tab opened with no item at all: the
 * server had nothing to ground the answer on.
 */
export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  /** The item's record number this conversation is about, if any. */
  assetTokenId?: string;
  createdAt: number;
  /** An answer that did not arrive: shown, but never sent back upstream. */
  failed?: boolean;
}

export type Threads = Record<string, ChatMessage[]>;

/** The conversation that is about no item in particular. */
export const GENERAL_THREAD = "general";

/** Keep the phone's copy small: the newest messages of each conversation. */
export const MAX_KEPT_PER_THREAD = 60;

/** The key of an item's conversation; a missing or odd number is the general one. */
export function threadKey(tokenId?: string | null): string {
  return tokenId && /^\d+$/.test(tokenId) ? `item:${tokenId}` : GENERAL_THREAD;
}

/** The record number a key stands for, or null for the general conversation. */
export function recordOfThread(key: string): string | null {
  return key.startsWith("item:") ? key.slice(5) : null;
}

export function withMessage(threads: Threads, key: string, message: ChatMessage): Threads {
  const list = [...(threads[key] ?? []), message].slice(-MAX_KEPT_PER_THREAD);
  return { ...threads, [key]: list };
}

/** Add a piece of a streamed answer to the last message of one conversation. */
export function withChunk(threads: Threads, key: string, chunk: string): Threads {
  const list = threads[key];
  if (!list || list.length === 0) return threads;
  const last = list[list.length - 1]!;
  if (last.role !== "assistant") return threads;
  return { ...threads, [key]: [...list.slice(0, -1), { ...last, content: last.content + chunk }] };
}

/** Mark the last answer of a conversation as one that did not arrive. */
export function withLastFailed(threads: Threads, key: string): Threads {
  const list = threads[key];
  if (!list || list.length === 0) return threads;
  const last = list[list.length - 1]!;
  if (last.role !== "assistant") return threads;
  return { ...threads, [key]: [...list.slice(0, -1), { ...last, failed: true }] };
}

/**
 * The turns that go upstream with the next question: a question whose answer
 * failed, or never came (stopped before any text), is left out together with
 * that answer. An error text is never sent to the model as if it had said it,
 * and two questions never go up in a row.
 */
export function upstreamTurns(messages: ChatMessage[]): Array<{ role: ChatRole; content: string }> {
  const out: Array<{ role: ChatRole; content: string }> = [];
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i]!;
    const next = messages[i + 1];
    if (m.role === "assistant" && (m.failed || m.content.length === 0)) continue;
    if (m.role === "user" && next?.role === "assistant" && (next.failed || next.content.length === 0)) continue;
    out.push({ role: m.role, content: m.content });
  }
  return out;
}

export function withoutThread(threads: Threads, key: string): Threads {
  if (!(key in threads)) return threads;
  const next = { ...threads };
  delete next[key];
  return next;
}

/**
 * The saved shape of earlier builds was one list for everything. Each of its
 * messages carried the item it was asked about, so the list splits cleanly.
 * Anything that is not a well-formed message is dropped.
 */
export function threadsFromLegacy(messages: unknown): Threads {
  if (!Array.isArray(messages)) return {};
  let threads: Threads = {};
  for (const m of messages) {
    if (!isMessage(m)) continue;
    // Earlier builds wrote an error into the answer, marked with ⚠️.
    const failed = m.role === "assistant" && m.content.startsWith("⚠️");
    threads = withMessage(threads, threadKey(m.assetTokenId), failed ? { ...m, failed: true } : m);
  }
  return threads;
}

function isMessage(m: unknown): m is ChatMessage {
  if (typeof m !== "object" || m === null) return false;
  const v = m as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    (v.role === "user" || v.role === "assistant") &&
    typeof v.content === "string" &&
    typeof v.createdAt === "number" &&
    (v.assetTokenId === undefined || typeof v.assetTokenId === "string") &&
    (v.failed === undefined || typeof v.failed === "boolean")
  );
}
