/** Messages as chat says them: what stands where a reply went elsewhere, and what an answer is. */
import type { Message } from "../collections/message.ts";
import { DELEGATED } from "./types.ts";

/**
 * What stands where a reply went elsewhere (`held`), as agents are told it:
 * in English, as they're told everything, with its person by `name`. People
 * read it in their own words (lib/held.ts).
 */
export function heldTold(m: Pick<Message, "held" | "via">, name?: string): string {
  const back = m.via?.kind === DELEGATED;
  if (m.held?.for) {
    return back
      ? `The answer went to ${name ?? m.held.for} only.`
      : `A reply only ${name ?? m.held.for} could see was moved to their Personal space.`;
  }
  return back
    ? "The answer stayed where it was written."
    : "A reply only some here could see was held back.";
}

/** Whether a message is an agent's final answer in its turn (`<run>:reply`), one that didn't fail. */
export const isAnswer = (m: Pick<Message, "_id" | "turn" | "failed" | "stopped">): boolean =>
  !!m.turn && m._id === `${m.turn}:reply` && !m.failed && !m.stopped;
