/**
 * Who an actor's work is for. An actor is `{ kind, id, … }`; the kind is open
 * (features add their own), and these are the six the code makes or checks:
 *
 * - `person`: someone with an account, signed in or acting through their
 *   key. Made by identity (`credential.actor`), and for a key by the api
 *   feature (`api_key.actor`: with its `key` and `scope`).
 * - `agent`: an agent working for someone (`for`). Made by agents.
 * - `contact`: someone outside the org, without an account, known through a
 *   WhatsApp number, a phone line, ChatGPT or a site's chat. Work can be for
 *   them, but they are never a person: nothing that checks a person sees
 *   one. Made by contacts (`contact.start`).
 * - `system`: trusted code acting for whoever called it (`via`). Made by the
 *   runtime (`ctx.as()`). It passes every rule.
 * - `maintenance`: the maintenance key, support's SQL. Made by the
 *   maintenance interface's routes, only; it is not `system`, so only the
 *   maintenance Actions let it in.
 * - `anonymous`: an HTTP request nobody is signed in to (`id: ""`). Made by
 *   `runtime.fetch` when no feature's `who` answers; an Action's `allow`
 *   decides what it may do.
 *   It is an actor, not the absence of one: a missing actor is the system.
 *
 * Two names that look like kinds are not actors. `routine` is an origin: a
 * routine runs as the person who set it up (`origin: { kind: "routine", … }`).
 * `space` is a kind of member (a space that is a member of another), and a
 * starting point for `reachOf`; it never acts.
 *
 * **Who, for whom, where.** All work runs as an actor (who), for whom it's
 * done (`for`, an agent's person or contact), and where (`in`): an opaque id,
 * as `id` is, that the runtime carries the way it carries the actor, since
 * it's the actor's. So everything a call causes is where the call was: its
 * nested calls, its tools, the Processors its events wake, its timers and
 * the Views observed for it; every event records it; `guard` and `allow` see
 * it; contexts say it (`ctx.in`). Each way in says it (a page's space, a
 * line's), and work done nowhere in particular (the system's, an app without
 * spaces) has none. What a place means (who's in it, what it draws on) is the
 * spaces feature's (`features/spaces`): there, an agent's work reaches
 * only where it is (design/work.md).
 *
 * **What an actor made from another keeps.** Code acting as someone else
 * (`ctx.as`) makes an actor from the one acting (`acting`). It keeps who that
 * was (`via`) and whom it works for (`for`) as they are, never who came
 * before them, and the facts the rules read, worked out once as it's made:
 *
 * - `behalf`: who works on its principal's behalf, as they are (`own`): the
 *   nearest one before it that is anyone but a person, a contact or the
 *   system, or works for someone (`for`), else one that acted through a key
 *   or as something set them going (`origin`). `null`: nobody, it's the
 *   principal's own work (`onBehalf`, `behalfOf`). Only the nearest: one
 *   further back is the record's.
 * - Whose work it is (`principalOf`): its own, a person's or a contact's; whom
 *   it works for (`for`); else that of who it came via, which `via` keeps
 *   (as whom it works for, or `principal`).
 * - What led to it, however far its code went on: the routines whose runs did
 *   (`routines`, by id, the first one first), so none starts again from its
 *   own work (`routinesOf`); and that something that happened started it,
 *   not a person (`byEvent`: a card moved), for the rules that then let it
 *   read less (the access feature).
 * - `root`: the job it was made in, a digest of that job's actor, for the
 *   owner to hold a job's code to its job. An actor code makes in a job has
 *   it (so `ctx.actor` there does, and what app code keeps of it); the owner
 *   takes it off what it keeps (the record, timers) and off the actor a job
 *   starts as (`rootless`).
 *
 * `behalf`, `principal`, `routines`, `byEvent` and `root` are Pairz's: an app
 * never sets them.
 *
 * So an actor is as large however much work came before it: the record keeps
 * the rest, each event naming what caused it (`cause`). Actors stored before
 * they kept these facts (1.0.0-rc.100 and older) are rewritten as the owner
 * starts (actor-migration.ts), each start what was written since the last.
 * One that wasn't (`unmigrated`) is never taken for a person's own work, nor
 * for nobody's: `onBehalf` says it's done for someone, and `principalOf`,
 * `behalfOf` and acting from it refuse it.
 *
 * Everyone who needs the person behind an actor asks here.
 */
import type { AllowContext, ProcessorDef } from "./define.ts";
import type { Actor, Event } from "./store.ts";

/** An object, as an actor's fields that hold one are read. */
const objectOf = (value: unknown): Actor | undefined =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as Actor : undefined;

/** Whether an actor is whom work is for (a person, a contact): its own principal. */
const principal = (actor: Actor) => actor.kind === "person" || actor.kind === "contact";

/**
 * Whether an actor was stored before actors kept their facts (1.0.0-rc.100
 * and older) and wasn't migrated since: it came `via` someone without saying
 * who works on its principal's behalf (`behalf`), or works for someone who
 * is such an actor (however far along `for`). Its facts are never worked out
 * from its past: it's done for someone (`onBehalf`), and whose work it is
 * isn't known (`principalOf` and acting from it refuse it).
 */
export const unmigrated = (actor: Actor): boolean => {
  for (let at: Actor | undefined = actor; at; at = objectOf(at.for)) {
    if (at.via !== undefined && !("behalf" in at)) return true;
  }
  return false;
};

/**
 * Whether an actor's code works on someone's behalf by who it is: anyone but
 * whom work is for (a person, a contact) and the system. Features name their
 * own kinds; whatever they are, code that comes via one is never a person's own.
 */
const worker = (actor: Actor) => !principal(actor) && actor.kind !== "system";

/** Work from an actor whose facts aren't known (`unmigrated`), refused. */
const unknown = () =>
  Object.assign(
    new Error(
      "This actor was stored before actors kept whose work they do (1.0.0-rc.100 or older), " +
        "and wasn't migrated: nothing is done from it.",
    ),
    { code: "forbidden", public: true },
  );

/**
 * Whether a person's work is done for them rather than by them: through a
 * key, set going by something (`origin`: a routine), or by code acting as
 * them for whoever works for them (`behalf`: anyone but a person, a contact
 * or the system, someone who works `for` them, a key, or such work). What
 * only a person decides (`inPerson`) never comes this way, and where it is
 * narrows what it reaches (the access feature). Read from the actor's
 * fields: an `unmigrated` one is done for someone.
 */
export function onBehalf(actor: Actor): boolean {
  return typeof actor.key === "string" || !!actor.origin || unmigrated(actor) ||
    (actor.behalf !== undefined && actor.behalf !== null);
}

/**
 * Who works on the principal's behalf in an actor's work, as they are
 * (`own`): the actor itself, when it works for someone (`for`) or is anyone
 * but a person, a contact or the system; else who did before it (`behalf`);
 * else the actor itself, when it acts through a key or as something set it
 * going (`origin`). None: the principal's own work. The nearest is kept:
 * one before it is the record's (`cause`). Each feature reads what it set on
 * its own (which of its own works, and where).
 */
export function behalfOf(actor: Actor | undefined): Actor | undefined {
  if (!actor) return undefined;
  if (objectOf(actor.for) || worker(actor)) return own(actor);
  if (unmigrated(actor)) throw unknown();
  return objectOf(actor.behalf) ??
    (typeof actor.key === "string" || actor.origin ? own(actor) : undefined);
}

/**
 * The routines whose runs led to an actor's work, by id: those it keeps
 * (`routines`), and the one that set it, or whom it works for, going
 * (`origin`). Read from `origin` too, so an actor stored before actors kept
 * them says the one it had.
 */
export function routinesOf(actor: Actor | undefined): string[] {
  const found = new Set<string>();
  for (let at = actor; at; at = objectOf(at.for)) {
    for (const id of Array.isArray(at.routines) ? at.routines : []) found.add(String(id));
    const origin = objectOf(at.origin);
    if (origin?.kind === "routine") found.add(String(origin.id));
  }
  return [...found];
}

/** Whether something that happened started an actor's work, not a person (`byEvent`). */
export function byEvent(actor: Actor | undefined): boolean {
  for (let at = actor; at; at = objectOf(at.for)) if (at.byEvent === true) return true;
  return false;
}

/** What led to the work of an actor made from `actors`, as it keeps it: nothing, most often. */
export function ledBy(
  ...actors: (Actor | undefined)[]
): { routines?: string[]; byEvent?: true } {
  const routines = [...new Set(actors.flatMap(routinesOf))];
  return {
    ...(routines.length ? { routines } : {}),
    ...(actors.some(byEvent) ? { byEvent: true } : {}),
  };
}

/** Where an actor's work is (`in`), if it's anywhere. */
export const whereOf = (actor: Actor | undefined): string | undefined =>
  typeof actor?.in === "string" ? actor.in : undefined;

/**
 * Whether an Action's (or a query's, an event's) `allow` lets `actor` in: an
 * agent only when it lets in whom it works for (`for`) too, so an agent never
 * reaches what its person couldn't call. The runtime asks it wherever an
 * actor calls: from outside, and in code acting for someone (`ctx.call`).
 */
export function allows<I>(
  allow: (actor: Actor, input: I) => boolean,
  actor: Actor,
  input: I,
): boolean;
export function allows<I>(
  allow: (actor: Actor, input: I, ctx: AllowContext) => boolean | Promise<boolean>,
  actor: Actor,
  input: I,
  reads: (who: Actor) => AllowContext,
): boolean | Promise<boolean>;
export function allows<I>(
  allow: (actor: Actor, input: I, ctx: AllowContext) => boolean | Promise<boolean>,
  actor: Actor,
  input: I,
  reads?: (who: Actor) => AllowContext,
): boolean | Promise<boolean> {
  const check = (who: Actor, as: Actor): boolean | Promise<boolean> => {
    const ctx: AllowContext = {
      actor: as,
      in: whereOf(as),
      get db() {
        if (!reads) throw new Error("A database-backed allow needs a caller's reads");
        return reads(as).db;
      },
    };
    const yes = allow(who, input, ctx);
    const behalf = who.kind === "agent" && who.for && typeof who.for === "object"
      ? who.for as Actor
      : undefined;
    if (!behalf || !yes) return yes;
    // A principal's permission is read within their reach, in the caller's place, made from
    // the caller: the owner finds it within the caller's job (`root`).
    const next = () => check(behalf, acting(as, behalf)!);
    return typeof yes === "boolean" ? next() : yes.then((ok) => ok && next());
  };
  return check(actor, actor);
}

/**
 * A named grant: the system, for one reason (`ctx.as(grant("hand-over"))`).
 * Going beyond what an actor may is trusted code's to decide, never a
 * model's, and it says so: what it does is recorded as the grant, `via`
 * whose work it was, and `in` where that was. The rules let the system
 * through, so code using one decides what leaves it.
 */
export const grant = (name: string): Actor => ({ kind: "system", id: name });

/**
 * Whom a Processor's delivery of an event runs as: the event's actor, or,
 * for one that names a grant (`as`), that grant on its own authority, for
 * nobody (no `via`), where the event was. The owner holds the delivery's job
 * to it, and the executor runs the Processor as it.
 */
export const deliveryActor = (
  processor: Pick<ProcessorDef, "as">,
  event: Pick<Event, "actor">,
): Actor | undefined =>
  processor.as === undefined ? event.actor : {
    ...grant(processor.as),
    ...(whereOf(event.actor) !== undefined ? { in: whereOf(event.actor) } : {}),
  };

/**
 * Who an actor is, for counting what they hold and ending them (browsers,
 * tickets): a key of a person's (`actor.key`) is apart from them, so revoking
 * it ends its own alone, and signing out ends none of its.
 */
export const holderOf = (actor: Actor): string =>
  `${actor.kind}:${actor.id}${typeof actor.key === "string" ? `|key:${actor.key}` : ""}`;

/**
 * Whom work is for: the person or the contact acting; else whom it works for
 * (`for`); else whose work the one it came via did (`via` keeps it). Read
 * from the actor's fields, never its past: an `unmigrated` actor's is refused.
 */
export function principalOf(actor: Actor | undefined): Actor | undefined {
  if (!actor) return undefined;
  if (principal(actor)) return actor;
  const of = objectOf(actor.for);
  if (of) return whose(of);
  if ("principal" in actor) return objectOf(actor.principal);
  if (unmigrated(actor)) throw unknown();
  const via = objectOf(actor.via);
  return via && whose(via);
}

/** Whose work one an actor keeps (`kept`) did: its own, whom it works for, or its `principal`. */
function whose(actor: Actor): Actor | undefined {
  if (principal(actor)) return actor;
  const of = objectOf(actor.for);
  return of && principal(of) ? of : objectOf(actor.principal);
}

/** The person whose work this is: the one acting, whom it works for, or whose work it came from. */
export function personOf(actor: Actor | undefined): string | undefined {
  const principal = principalOf(actor);
  return principal?.kind === "person" ? principal.id : undefined;
}

/**
 * What an actor holding someone's credential (a developer key, later an
 * OAuth token) may use from outside, by exact name: Actions it calls,
 * queries it runs (`message.conversation`), Views it has rendered, and
 * collections it reads and writes directly. No wildcards: a later Action
 * is never in it by accident.
 */
export type Scope = {
  call?: string[];
  query?: string[];
  view?: string[];
  read?: string[];
  write?: string[];
};

/**
 * Whether `actor` may use `name` (of `what`: a call, a query…) from outside:
 * an actor without a `scope` (a person, a contact) may use anything its
 * `allow`s and the rules let it; one with a scope, only what it lists. The
 * runtime asks only where a call from outside comes in, never inside jobs: an
 * Action it may call does its work (writing what it writes) as usual.
 */
export function inScope(actor: Actor | undefined, what: keyof Scope, name: string): boolean {
  if (actor?.scope === undefined) return true;
  const listed = (actor.scope as Scope | null)?.[what];
  return Array.isArray(listed) && listed.includes(name);
}

/**
 * An outside caller's own id for a call (an `Idempotency-Key`), as the call
 * id it becomes: theirs alone, so two callers' same id are two calls. 1 to
 * 200 visible ASCII characters (else thrown, `invalid`), from someone: an
 * anonymous caller is nobody to tell apart, so it has none.
 */
export function callIdOf(actor: Actor, given: string): string {
  if (!/^[\x21-\x7e]{1,200}$/.test(given)) {
    throw Object.assign(new Error("A call's id is 1 to 200 visible ASCII characters."), {
      code: "invalid",
      public: true,
    });
  }
  if (actor.kind === "anonymous") {
    throw Object.assign(new Error("A call's own id needs a caller: sign in, or call with a key."), {
      code: "invalid",
      public: true,
    });
  }
  return `call:${encodeURIComponent(holderOf(actor))}:${given}`;
}

/**
 * Who code acting as `other` is (see `Context.as`): `other`, `via` `actor`,
 * where the work is unless it says where, and (as someone else) in its
 * conversation, with what its person approved: a tool acting as its agent's
 * person is bound as the agent is. None: the system, via `actor`. With
 * nobody acting (`actor`), `other` as it is. What led to either's work goes
 * on with it (`ledBy`).
 *
 * It keeps `actor`, and whom `other` works for, as they are (`kept`), with
 * the facts the rules read worked out from them (see the module's header),
 * and the job it's made in (`root`): never who came before them, so however
 * long the work behind it, it's as large. From an `unmigrated` actor it's
 * refused.
 */
export const acting = (actor: Actor | undefined, other?: Actor): Actor | undefined => {
  if (!actor) return other && rootless(other);
  const where = whereOf(actor);
  const of = other && objectOf(other.for);
  const made: Actor = other
    ? {
      ...own(other),
      ...(of ? { for: kept(of) } : other && "for" in other ? { for: other.for } : {}),
      ...(!("in" in other) && where !== undefined ? { in: where } : {}),
      ...(!("thread" in other) && typeof actor.thread === "string" ? { thread: actor.thread } : {}),
      ...(!("approved" in other) && Array.isArray(actor.approved)
        ? { approved: actor.approved }
        : {}),
    }
    : { kind: "system", id: "system", ...(where !== undefined ? { in: where } : {}) };
  return {
    ...made,
    ...ledBy(actor, other),
    via: kept(actor),
    behalf: behalfOf(actor) ?? null,
    root: typeof actor.root === "string" ? actor.root : rootOf(actor),
  };
};

/** Fields an actor has from who acted before it, or for whom, not from who it is. */
const PAST = new Set(["via", "for", "behalf", "principal", "routines", "byEvent", "root"]);

/** Who an actor is, alone: without who acted before it, whom it works for, or what follows. */
export function own(actor: Actor): Actor {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(actor)) if (!PAST.has(key)) out[key] = actor[key];
  return out as Actor;
}

/**
 * What an actor made from `actor` keeps of it (`via`), or of whom it works
 * for (`for`): who they are (`own`), and the facts of their work, never who
 * came before them. Who worked on their principal's behalf (`behalf`), when
 * they were made from someone; and, but for a person's or a contact's own,
 * whose work it is: whom it works for (`for`) when that's whose, else
 * `principal`. So it's two levels deep at most. An `unmigrated` actor's facts
 * aren't known: refused.
 */
export function kept(actor: Actor): Actor {
  if (unmigrated(actor)) throw unknown();
  const out = own(actor);
  if ("behalf" in actor) out.behalf = actor.behalf ?? null;
  const whom = objectOf(actor.for);
  if (whom && principal(whom)) out.for = kept(whom);
  else if (!principal(actor)) {
    const whose = principalOf(actor);
    if (whose) out.principal = kept(whose);
  }
  return out;
}

/**
 * An actor without the job it was made in (`root`), as the record, a timer
 * and a job's own actor keep it: where it's taken up again, it starts a job
 * of its own.
 */
export function rootless<A extends Actor | undefined>(actor: A): A {
  if (!actor || !("root" in actor)) return actor;
  const { root: _, ...rest } = actor as Actor;
  return rest as A;
}

/** Each job actor's `root`, worked out once (the owner asks on every op). */
const roots = new WeakMap<Actor, string>();

/**
 * Which job an actor's work is, as `root` names it: a digest of the job's
 * actor (`rootless`), as `sameJson` sees it (key order doesn't count). It
 * tells jobs apart, for code that keeps to its own, and proves nothing:
 * trusted code could name any.
 */
export function rootOf(actor: Actor): string {
  let root = roots.get(actor);
  if (root === undefined) roots.set(actor, root = digest(canonical(rootless(actor))));
  return root;
}

/** A JSON value as text, its keys sorted and undefined fields left out. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v ?? null)).join(",")}]`;
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  const record = value as Record<string, unknown>;
  return `{${
    Object.keys(record).filter((key) => record[key] !== undefined).sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`).join(",")
  }}`;
}

/** 64 bits of a text (cyrb53's mixing, both halves), as 16 hex digits. */
function digest(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}
