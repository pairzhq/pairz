/**
 * What set a turn going, when a person set it up to go without them (a
 * routine's run). It rides on the actor, which only code can set: nobody can
 * claim it from outside, as they could a message's `via`. Other features scope
 * what they let by it (computers: a yes for this routine). `rev` is which
 * version of it: what's let for one doesn't cover it once it's changed.
 */
import { type Actor, principalOf } from "../../../runtime/mod.ts";

export type Origin = {
  /** What it is: `routine`. */
  kind: string;
  id: string;
  /** As people say it: "Morning news". */
  name: string;
  rev: number;
  /** Where to see it, on this app. */
  path?: string;
};

/**
 * What set this actor's work going: theirs, or that of whom an agent works
 * for (`for`, kept as they are: see the runtime's actor.ts).
 */
export function originOf(actor: Actor | undefined): Origin | undefined {
  const whom = actor?.for && typeof actor.for === "object" ? actor.for as Actor : undefined;
  return (actor?.origin || whom?.origin || undefined) as Origin | undefined;
}

/** How a grant names it: which one, whatever its version. */
export const originKey = (origin: Pick<Origin, "kind" | "id">) => `${origin.kind}:${origin.id}`;

/**
 * Whom an agent's run works for, as what comes back to it works for them
 * again (a reply that resumes it, a notification, a job's end): the person
 * as they are (staff, a key's limit), with what set the work going (a
 * routine's run), never where they asked from nor who acted before them.
 * None when the run works for nobody (it runs as the system).
 */
export function workingFor(actor: Actor | undefined): Actor | undefined {
  const principal = principalOf(actor);
  if (!principal) return undefined;
  const origin = originOf(actor);
  const { in: _in, via: _via, behalf: _behalf, for: _for, thread: _thread, ...who } = principal;
  return { ...who, ...(origin ? { origin } : {}) } as Actor;
}
