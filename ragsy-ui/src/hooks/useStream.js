import { useCallback, useRef, useState } from "react";
import { API_BASE } from "./useRAGsy";

/**
 * Reads the SSE body of POST /ask/stream.
 *
 * Two details the naive version gets wrong, both of which bite on real
 * responses: a network chunk can end mid-line, and it can end mid-UTF-8
 * sequence (very visible with Arabic answers). So we decode with
 * {stream: true} and carry the trailing partial line over in a buffer.
 */
export async function askStream(question, { onDelta, onDone, onError, signal, sources }) {
  let response;
  try {
    response = await fetch(`${API_BASE}/ask/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // `sources` omitted entirely when null → backend searches every document.
      body: JSON.stringify(
        sources && sources.length ? { question, sources } : { question },
      ),
      signal,
    });
  } catch (error) {
    if (error.name === "AbortError") return;
    onError?.("Can't reach the server right now.");
    return;
  }

  // The index-is-empty guard fires before the stream opens, as a plain 400.
  if (!response.ok || !response.body) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = await response.json();
      if (typeof body?.detail === "string") message = body.detail;
    } catch {
      /* keep the status line */
    }
    onError?.(message);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  const handleLine = (line) => {
    if (!line.startsWith("data:")) return false;
    const data = line.slice(5).trim();
    if (!data) return false;
    if (data === "[DONE]") return true;
    try {
      const parsed = JSON.parse(data);
      if (parsed.delta) onDelta?.(parsed.delta);
      if (parsed.error) onError?.(parsed.error);
    } catch {
      /* a malformed frame should not kill the stream */
    }
    return false;
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? ""; // last item may be a partial line

      for (const line of lines) {
        if (handleLine(line.trimEnd())) {
          onDone?.(true);
          return;
        }
      }
    }

    buffer += decoder.decode();
    if (handleLine(buffer.trim())) {
      onDone?.(true);
      return;
    }
    // The body ended without a [DONE] frame: the connection dropped mid-answer.
    onDone?.(false);
  } catch (error) {
    if (error.name === "AbortError") return; // user pressed Stop
    onError?.(error.message || "Stream failed");
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Wraps askStream with React state plus a cancel handle for the Stop button. */
export function useStream() {
  const [streaming, setStreaming] = useState(false);
  const controllerRef = useRef(null);

  const start = useCallback(async (question, handlers = {}, sources = null) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStreaming(true);

    await askStream(question, {
      ...handlers,
      sources,
      signal: controller.signal,
      onDone: (completed) => {
        handlers.onDone?.(completed);
      },
      onError: (message) => {
        handlers.onError?.(message);
      },
    });

    if (controllerRef.current === controller) {
      controllerRef.current = null;
      setStreaming(false);
    }
  }, []);

  const stop = useCallback(() => {
    controllerRef.current?.abort();
    controllerRef.current = null;
    setStreaming(false);
  }, []);

  return { streaming, start, stop };
}
