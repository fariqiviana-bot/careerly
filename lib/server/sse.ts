export type SseEventName = "status" | "delta" | "result" | "done" | "error";

export const SSE_RESPONSE_HEADERS: Record<string, string> = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
};

const encoder = new TextEncoder();

export function formatSseEvent(event: SseEventName, data: unknown): Uint8Array {
  const payload = typeof data === "string" ? data : JSON.stringify(data);
  const lines = payload.split(/\r?\n/).map((line) => `data: ${line}`).join("\n");
  return encoder.encode(`event: ${event}\n${lines}\n\n`);
}

export interface SseWriter {
  readonly aborted: boolean;
  readonly emittedAnyToken: boolean;
  send: (event: SseEventName, data: unknown) => boolean;
  sendDelta: (data: unknown) => boolean;
  close: () => void;
}

export function createSseResponse(
  signal: AbortSignal | undefined,
  handler: (writer: SseWriter) => Promise<void>
): Response {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      let emittedAnyToken = false;

      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          // Stream may already be closed by client disconnect
        }
      };

      const onAbort = () => {
        close();
      };
      if (signal) {
        if (signal.aborted) {
          close();
          return;
        }
        signal.addEventListener("abort", onAbort, { once: true });
      }

      const writer: SseWriter = {
        get aborted() {
          return Boolean(signal?.aborted) || closed;
        },
        get emittedAnyToken() {
          return emittedAnyToken;
        },
        send(event, data) {
          if (closed || signal?.aborted) return false;
          try {
            controller.enqueue(formatSseEvent(event, data));
            return true;
          } catch {
            closed = true;
            return false;
          }
        },
        sendDelta(data) {
          if (closed || signal?.aborted) return false;
          emittedAnyToken = true;
          return writer.send("delta", data);
        },
        close,
      };

      try {
        await handler(writer);
      } catch (err: any) {
        if (!writer.aborted) {
          writer.send("error", {
            code: err?.code || "AI_STREAM_ERROR",
            error: "AI generation failed",
          });
        }
      } finally {
        if (signal) {
          signal.removeEventListener("abort", onAbort);
        }
        close();
      }
    },
  });

  return new Response(stream, {
    status: 200,
    headers: SSE_RESPONSE_HEADERS,
  });
}

export function splitTextChunks(text: string, chunkSize = 48): string[] {
  const clean = String(text || "");
  if (!clean) return [];
  const words = clean.split(/(\s+)/);
  const chunks: string[] = [];
  let buf = "";
  for (const w of words) {
    if (buf.length + w.length > chunkSize && buf.length > 0) {
      chunks.push(buf);
      buf = w;
    } else {
      buf += w;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}