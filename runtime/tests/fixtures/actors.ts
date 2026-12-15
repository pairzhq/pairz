/**
 * Actors as Pairz's code makes them, by its ways in and its features (an
 * agent's turn, its tools, a routine's run, a job's notice), built twice: as
 * actors are made now (`acting`), and as they were made before (each actor
 * whole, `before`; 1.0.0-rc.100's, `cut`). And the rules as they read them
 * before, walking the past (the reference), and as they read them now.
 */
import { type Actor, grant } from "../../mod.ts";
import { acting, behalfOf, onBehalf, principalOf, rootless, whereOf } from "../../actor.ts";
import { originOf } from "../../../features/chat/lib/origin.ts";

export type Acting = (actor: Actor | undefined, other?: Actor) => Actor | undefined;

/** `acting` as it was before 1.0.0-rc.100: each actor whole, all of its past. */
export const before: Acting = (actor, other) =>
  other
    ? {
      ...other,
      ...(actor ? { via: actor } : {}),
      ...(!("in" in other) && whereOf(actor) !== undefined ? { in: whereOf(actor) } : {}),
      ...(!("thread" in other) && typeof actor?.thread === "string"
        ? { thread: actor.thread }
        : {}),
      ...(!("approved" in other) && Array.isArray(actor?.approved)
        ? { approved: actor.approved }
        : {}),
    }
    : actor
    ? {
      kind: "system",
      id: "system",
      via: actor,
      ...(whereOf(actor) !== undefined ? { in: whereOf(actor) } : {}),
    }
    : undefined;

/** What 1.0.0-rc.100 kept of a past (its `pastKept`): `via` steps, each with `whom` of `for`'s. */
function pastKept(actor: Actor, via: number, whom: number): Actor {
  const { via: earlier, for: of, ...out } = actor as Actor & { for?: unknown };
  const kept: Actor = out;
  if (of !== undefined) {
    kept.for = of && typeof of === "object" ? pastKept(of as Actor, whom, 0) : of;
  }
  if (earlier && via > 1) kept.via = pastKept(earlier, via - 1, whom);
  return kept;
}

/** `acting` as 1.0.0-rc.100 had it: 8 steps of `via`, 6 of the past of whom it acts for. */
export const cut: Acting = (actor, other) => {
  const made = before(actor && pastKept(actor, 8, 6), other);
  return made && {
    ...made,
    ...(made.for && typeof made.for === "object" ? { for: pastKept(made.for as Actor, 6, 0) } : {}),
  };
};

/** Whom work is for, as the rules found it: along `for`, then `via`, 4 steps. */
export function wasPrincipal(actor: Actor | undefined): Actor | undefined {
  for (let a = actor, hops = 0; a && hops < 4; hops++) {
    if (a.kind === "person" || a.kind === "contact") return a;
    a = (a.for ?? a.via) as Actor | undefined;
  }
  return undefined;
}

/** Whether work was done for a person, as the rules found it: along `via`, 5 steps. */
export function wasOnBehalf(actor: Actor): boolean {
  for (let a: Actor | undefined = actor, hops = 0; a && hops < 5; hops++) {
    if (typeof a.key === "string" || a.origin || (a !== actor && a.kind === "agent")) return true;
    a = a.via;
  }
  return false;
}

/** What set the work going, as chat found it: along `for`, 4 steps. */
function wasOrigin(actor: Actor | undefined): unknown {
  for (let a = actor, hops = 0; a && hops < 4; hops++) {
    if (a.origin) return a.origin;
    a = a.for as Actor | undefined;
  }
  return undefined;
}

/** The agent at work, as the spaces feature found it (`elevate`): along `via`, however far. */
function wasAtWork(actor: Actor | undefined): string | undefined {
  let at = actor;
  while (at && !(at.kind === "agent" && typeof at.thread === "string")) at = at.via;
  return at && `${at.id}:${String(at.thread)}`;
}

/** The agent at work, as the spaces feature finds it now: itself, or who works on the behalf. */
function atWork(actor: Actor | undefined): string | undefined {
  const agent = (a: Actor | undefined) =>
    a?.kind === "agent" && typeof a.thread === "string" ? a : undefined;
  const at = agent(actor) ?? agent(behalfOf(actor));
  return at && `${at.id}:${String(at.thread)}`;
}

export type Rules = {
  onBehalf(actor: Actor): boolean;
  principalOf(actor: Actor | undefined): Actor | undefined;
  originOf(actor: Actor | undefined): unknown;
  atWork(actor: Actor | undefined): string | undefined;
};

/** The rules as they read the past, before. */
export const WERE: Rules = {
  onBehalf: wasOnBehalf,
  principalOf: wasPrincipal,
  originOf: wasOrigin,
  atWork: wasAtWork,
};
/** The rules as they read actors' facts, now. */
export const ARE: Rules = { onBehalf, principalOf, originOf, atWork };

/**
 * What the rules answer of an actor, and of who it came via (the spaces
 * feature's `elevate` asks of it), and of whom it works for: whatever
 * decides anything.
 */
export function answers(rules: Rules, actor: Actor): unknown {
  const of = (who: Actor | undefined) => {
    if (!who) return undefined;
    const principal = rules.principalOf(who);
    return {
      kind: who.kind,
      onBehalf: rules.onBehalf(who),
      inPerson: who.kind === "person" && !rules.onBehalf(who),
      principal: principal && {
        kind: principal.kind,
        id: principal.id,
        onBehalf: rules.onBehalf(principal),
        in: whereOf(principal),
        staff: principal.staff === true,
        key: principal.key,
        origin: rules.originOf(principal),
      },
      origin: rules.originOf(who),
      in: whereOf(who),
      atWork: rules.atWork(who),
    };
  };
  return {
    ...of(actor),
    via: of(actor.via),
    for: of(actor.for && typeof actor.for === "object" ? actor.for as Actor : undefined),
  };
}

/** How actors are made: by `acting` (now, or before), and whose work an agent's turn is. */
export type Make = { as: Acting; principalOf(actor: Actor | undefined): Actor | undefined };
export const NOW: Make = { as: acting, principalOf };
export const BEFORE: Make = { as: before, principalOf: wasPrincipal };
export const RC100: Make = { as: cut, principalOf: wasPrincipal };

/** An actor as the record or a timer keeps it, and gives it back: whole, as JSON, its job gone. */
export const stored = (actor: Actor): Actor => rootless(JSON.parse(JSON.stringify(actor)));

export const ana: Actor = { kind: "person", id: "ana", in: "s1" };
export const key: Actor = {
  kind: "person",
  id: "ana",
  key: "k1",
  scope: { call: ["chat.send"] },
  in: "s1",
};
export const staff: Actor = { kind: "person", id: "sam", staff: true, in: "s1" };
export const carla: Actor = { kind: "contact", id: "c1", web: "site", in: "s1" };
const ROUTINE = { kind: "routine", id: "r1", name: "Morning news", rev: 0, path: "/routine/r1" };

/**
 * An agent's turn, as chat starts one (`asAgent`): as its agent, for whose the
 * writing it heard was, in its chat's space and in its chat. Its Processor
 * runs as the writing's actor, as the record kept it.
 */
export const turn = (m: Make, by: Actor, agent = "north", thread = "t1"): Actor =>
  m.as(stored(by), {
    kind: "agent",
    id: agent,
    for: m.principalOf(stored(by)),
    in: "s1",
    thread,
  })!;

/**
 * A job an agent waited on, ending, as the computers feature tells it: its
 * tool set the watch's timer as the system (`start_job`), and the watch, run
 * by it, tells the agent's person in its chat (`computer.watch`), as them.
 */
export const notice = (m: Make, agentTurn: Actor, person: Actor = ana): Actor =>
  m.as(stored(m.as(agentTurn)!), { kind: "person", id: person.id, in: "s1" })!;

/** A routine run, as `routine.fire` runs it: from its timer, set by its maker. */
export const routineRun = (m: Make): Actor =>
  m.as({ kind: "person", id: "ana" }, {
    kind: "person",
    id: "ana",
    origin: ROUTINE,
    in: "s1",
  })!;

/** Every shape of actor Pairz makes that the rules read, made as `m` makes them. */
export function shapes(m: Make): Record<string, Actor> {
  const agent = turn(m, ana);
  const handedOver = m.as(agent, grant("chat.hand-over"))!;
  const routine = routineRun(m);
  const routineTurn = turn(m, routine);
  const told = notice(m, agent);
  const contactTurn = turn(m, carla, "lead", "t3");
  const asPerson = (at: Actor) => m.as(at, { ...m.principalOf(at)!, in: undefined })!;
  return {
    "someone in the browser": ana,
    "a key": key,
    "staff": staff,
    "a contact in a site's chat": carla,
    "an agent's turn": agent,
    "an agent's turn, for a key": turn(m, key),
    "an agent's turn, for staff": turn(m, staff),
    "an agent's tool acting as its person (ctx.as(person))": asPerson(agent),
    "an agent's tool as the system (ctx.as())": m.as(agent)!,
    "an agent's tool as its person, then the system": m.as(asPerson(agent))!,
    "an agent's tool with a grant": handedOver,
    "a hand-over's turn": turn(m, handedOver, "scout", "t2"),
    "a routine run": routine,
    "a routine's agent turn": routineTurn,
    "a routine's agent's tool, as its person": asPerson(routineTurn),
    "a job notice (computer.watch's tell)": told,
    "the turn a job notice starts": turn(m, told),
    "that turn's tool, as the system": m.as(turn(m, told))!,
    "a contact's turn": contactTurn,
    "a contact's turn's tool, as the contact": m.as(contactTurn, carla)!,
    "a contact's turn's tool, as the system": m.as(contactTurn)!,
    // An app's own agent, working for nobody (no `for`), in a conversation.
    "an agent working for nobody": bot,
    "its code as a person": m.as(bot, { ...ana })!,
    "its code as the system, then as a person": m.as(m.as(bot)!, { ...ana })!,
  };
}

/** An agent an app runs as itself, for nobody, in a conversation. */
export const bot: Actor = { kind: "agent", id: "bot", in: "s1", thread: "t9" };

/**
 * One job an agent waited on, as the computers feature tells it, and the
 * agent's next turn, the notice heard: what the loop that doubled actors
 * went through, each time.
 */
export const lap = (m: Make, agentTurn: Actor): Actor => turn(m, notice(m, agentTurn));
