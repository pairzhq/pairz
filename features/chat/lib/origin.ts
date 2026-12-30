/**
 * What set a turn going, when a person set it up to go without them (a
 * routine's run). It rides on the actor, which only code can set: nobody can
 * claim it from outside, as they could a message's `via`. Other features scope
 * what they let by it (computers: a yes for this routine). `rev` is which
 * version of it: what's let for one doesn't cover it once it's changed.
 *
 * It says which one a yes is for, and no more. How the work got there (every
 * routine whose run led to it, and whether an event started it) goes on with
 * the actor by itself (the runtime's `ledBy`), and what outlives an actor
 * keeps it too (`workingFor`): an answer, a job's end, go on as the same run.
 */
import { type Actor, ledBy, principalOf } from "../../../runtime/mod.ts";
import { sameJson } from "../../../runtime/registry.ts";
import { outsideOf } from "../../spaces/contract.ts";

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
 * routine's run), what led to it and what it's held to (an agent from
 * outside behind it), never where they asked from nor who acted before them.
 * None when the run works for nobody (it runs as the system).
 */
export function workingFor(actor: Actor | undefined): Actor | undefined {
  const principal = principalOf(actor);
  if (!principal) return undefined;
  const origin = originOf(actor);
  const outside = outsideOf(actor);
  const { in: _in, via: _via, behalf: _behalf, for: _for, thread: _thread, ...who } = principal;
  return {
    ...who,
    ...(origin ? { origin } : {}),
    ...(outside ? { outside } : {}),
    ...ledBy(actor),
  } as Actor;
}

/** Whether what two actors do is let alike: for the same person, set going and held to the same. */
export const sameWork = (a: Actor | undefined, b: Actor | undefined): boolean =>
  sameJson(workingFor(a) ?? null, workingFor(b) ?? null);
