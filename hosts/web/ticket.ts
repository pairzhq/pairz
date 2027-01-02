/**
 * The page's ticket for a connection: `POST <base>/connect`, which trades
 * the cookie the runtime keeps for a one-time ticket, and says whom it's for.
 * Asked as the page opens and again whenever its connection needs a new one
 * (`host.tsx`). What keeps it from one for now it waits out (`untilAnswered`):
 * without this, one such moment failed what the page was showing until it was
 * reloaded.
 */
import { untilAnswered } from "../../runtime/client.ts";
import { say } from "./host-words.ts";
import type { Who } from "./host.tsx";

/** What the runtime answered, or the error it said. */
export async function answered<T>(
  response: Response,
  what: "couldntComeIn" | "couldntConnect",
): Promise<T> {
  if (!response.ok) {
    const said = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(said?.error ?? `${say(what)}: ${response.statusText}`);
  }
  return await response.json() as T;
}

/**
 * A ticket for one connection from the app at `base` (`""` for this
 * origin's root), or nothing when the browser is nobody (401). It asks
 * `most` times at most (the page: until it's answered), then throws what
 * the last answer said.
 */
export async function ticketFrom(
  base: string,
  send: typeof fetch = globalThis.fetch.bind(globalThis),
  most = Infinity,
): Promise<{ ticket: string; actor: Who } | undefined> {
  const response = await untilAnswered(() => send(`${base}/connect`, { method: "POST" }), most)
    .catch(() => {
      throw new Error(say("couldntConnect"));
    });
  return response.status === 401 ? undefined : await answered(response, "couldntConnect");
}
