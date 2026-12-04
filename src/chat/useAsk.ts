/**
 * useAsk — one conversation about one item (or the general one): append the
 * question, open a streaming answer, and add its pieces as they arrive. On an
 * error the answer bubble shows the error text.
 *
 * Only this conversation's recent turns go upstream, with the item's record
 * number; the server loads the item's facts itself (META-T28).
 */
import { useCallback, useRef, useEffect } from "react";
import { useChatStore } from "./store";
import { recordOfThread, threadKey, upstreamTurns, type ChatMessage } from "./threads";
import { streamAsk } from "../services/ask";
import { recentTurns } from "../services/ask-request";

const NO_MESSAGES: ChatMessage[] = [];

export function useAsk(assetTokenId?: string) {
  const key = threadKey(assetTokenId);
  const messages = useChatStore((s) => s.threads[key] ?? NO_MESSAGES);
  const streaming = useChatStore((s) => s.streamingKey === key);
  const busyElsewhere = useChatStore((s) => s.streamingKey !== null && s.streamingKey !== key);
  const closeRef = useRef<(() => void) | null>(null);

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || useChatStore.getState().streamingKey !== null) return;
      const store = useChatStore.getState();
      const record = recordOfThread(key) ?? undefined;

      store.addMessage(key, { role: "user", content: trimmed, assetTokenId: record });
      const history = recentTurns(upstreamTurns(useChatStore.getState().threads[key] ?? []));

      store.addMessage(key, { role: "assistant", content: "", assetTokenId: record });
      store.setStreaming(key);

      closeRef.current = streamAsk(history, record, {
        onDelta: (chunk) => useChatStore.getState().appendToLast(key, chunk),
        onDone: () => useChatStore.getState().setStreaming(null),
        onError: (message) => {
          const s = useChatStore.getState();
          const list = s.threads[key] ?? [];
          // Show the error whether or not part of the answer already arrived.
          const hasText = !!list[list.length - 1]?.content;
          s.appendToLast(key, hasText ? `\n\n${message}` : message);
          s.failLast(key);
          s.setStreaming(null);
        },
      });
    },
    [key],
  );

  const stop = useCallback(() => {
    closeRef.current?.();
    closeRef.current = null;
    if (useChatStore.getState().streamingKey === key) useChatStore.getState().setStreaming(null);
  }, [key]);

  const clear = useCallback(() => {
    stop();
    useChatStore.getState().clearThread(key);
  }, [key, stop]);

  // Leaving the conversation stops its answer.
  useEffect(
    () => () => {
      if (closeRef.current) {
        closeRef.current();
        closeRef.current = null;
        if (useChatStore.getState().streamingKey === key) useChatStore.getState().setStreaming(null);
      }
    },
    [key],
  );

  return { messages, streaming, busyElsewhere, send, stop, clear };
}
