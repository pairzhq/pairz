/**
 * How the program connects again to the app after a connection drops: as oxian-js does by
 * default (from 250 ms, doubling, 30 s at most, give or take a fifth), saying why it was lost
 * (`lost`, attempt 1), and why it still can't connect when that changes (`lost`, a later attempt),
 * so a machine's log shows what dropped it and what kept it away: the network, the app going
 * away, a route in front of it, or a session it ended. A cause that repeats is said once.
 */
import type { createWorker } from "@oxian/oxian-js";

type ReconnectDelay = Exclude<
  Parameters<typeof createWorker>[0]["reconnectDelay"],
  false | undefined
>;

export function reconnects(lost: (why: string, attempt: number) => void): ReconnectDelay {
  let said: string | undefined;
  return ({ attempt, error }) => {
    const why = whyOf(error);
    if (attempt === 1 || why !== said) lost(why, attempt);
    said = why;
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
