/**
 * How the program connects again to the app after a connection drops: as oxian-js does by
 * default (from 250 ms, doubling, 30 s at most, give or take a fifth), saying first why it was
 * lost (`lost`, once per drop), so a machine's log shows what dropped it: the network, the app
 * going away, or a session it ended.
 */
import type { createWorker } from "@oxian/oxian-js";

type ReconnectDelay = Exclude<
  Parameters<typeof createWorker>[0]["reconnectDelay"],
  false | undefined
>;

export function reconnects(lost: (why: string) => void): ReconnectDelay {
  return ({ attempt, error }) => {
    if (attempt === 1) lost(whyOf(error));
    const base = Math.min(30_000, 250 * 2 ** (attempt - 1));
    return Math.round(base * (0.8 + Math.random() * 0.4));
  };
}

/** What an error says, with what caused it (a socket's close code and reason), in a line. */
export function whyOf(error: unknown): string {
  const parts: string[] = [];
  for (let at = error, depth = 0; at && depth < 3; depth++) {
    if (typeof at !== "object") {
      parts.push(String(at));
      break;
    }
    const { code, message, reason } = at as { code?: unknown; message?: unknown; reason?: unknown };
    const said = [code, message, reason].filter((x) => x !== undefined && x !== "").join(" ");
    if (said) parts.push(said);
    at = (at as { cause?: unknown }).cause;
  }
  return (parts.join(": ") || "no reason given").slice(0, 300);
}
