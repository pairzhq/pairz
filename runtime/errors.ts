/**
 * Refusals, as everything throws and answers them: a message people read, and
 * a code callers act on. `people` and `inPerson` are what most Actions `allow`
 * (`people` lets an agent working for a person in, `inPerson` never does); the
 * few that contacts may call too say `peopleOrContacts`. The runtime asks an
 * agent's `allow` for whom it works for too (see `allows`).
 *
 * A failure made `public` says its message to whoever called, wherever they
 * are: also to a model outside the app (over MCP), which no other error's
 * words reach (a driver's, a stack's, the runtime's about its insides, a
 * store's about a document). A tool's refusal meant for the model that
 * called it is public: "Search trips first."
 *
 * A failure is the caller's to act on, not a crash: over REST it answers a
 * 4xx with its code (its code's status, or 422 for an app's own code, such as
 * `username_taken`), and an error with no code a 500. `status` picks another.
 */
import type { Actor } from "./store.ts";
import { onBehalf } from "./actor.ts";

/**
 * What a failure says about itself beyond its code: whether its message is
 * for any caller (`public`), the HTTP status the REST API answers it with
 * (`status`, 400 to 599) when its code's isn't the one, and what its caller
 * needs to act on it (`detail`, strings: `{ field: "name" }` for a form to
 * show it by that field). A public failure's `detail` reaches its caller,
 * over REST and in a browser, as a schema's refusal's does.
 */
export type FailureOptions = {
  public?: boolean;
  status?: number;
  detail?: Record<string, string>;
};

export const failure = (
  code: string,
  message: string,
  options: FailureOptions = {},
): Error & { code: string; public?: true; status?: number; detail?: Record<string, string> } => {
  const { status, detail } = options;
  if (status !== undefined && !httpError(status)) {
    throw new RangeError(`failure("${code}"): status is an HTTP error status, 400 to 599`);
  }
  return Object.assign(
    new Error(message),
    { code },
    options.public ? { public: true as const } : {},
    status !== undefined ? { status } : {},
    detail ? { detail } : {},
  );
};

/** Whether a number is an HTTP error status: 400 to 599. */
export const httpError = (status: unknown): status is number =>
  Number.isInteger(status) && (status as number) >= 400 && (status as number) <= 599;

/** Whether an error's message is for any caller (`failure(code, message, { public: true })`). */
export const isPublic = (error: unknown): boolean =>
  (error as { public?: unknown } | null)?.public === true;
/**
 * The runtime's refusals of a request, by what it asks: who may do what (`forbidden`), its input,
 * or a name it doesn't know (`invalid`), something that isn't there (`notFound`). Each describes the
 * caller's own request and nothing past it, so it's public: a model told one can say it to its
 * person, or mend its call. Where the words would carry what the caller may not see, a site makes
 * a plain `failure` instead.
 */
export const forbidden = (message: string): Error & { code: string } =>
  failure("forbidden", message, { public: true });
export const invalid = (message: string): Error & { code: string } =>
  failure("invalid", message, { public: true });
export const notFound = (message: string): Error & { code: string } =>
  failure("not_found", message, { public: true });

/** Whom an agent works for (`for`), if it works for anyone. */
const behalf = (actor: Actor): Actor | undefined =>
  actor.kind === "agent" && actor.for && typeof actor.for === "object"
    ? actor.for as Actor
    : undefined;

/** People, keys acting for them, and an agent working for one of them. */
export const people = (actor: Actor): boolean =>
  actor.kind === "person" || (!!behalf(actor) && people(behalf(actor)!));
/**
 * A person themselves, for what only they decide (consent, keys, who's in a
 * space, their sessions and accounts): never a key, never an agent, whomever
 * it works for, and never work done for them (`onBehalf`: a routine set
 * going, code acting as them for an agent).
 */
export const inPerson = (actor: Actor): boolean => actor.kind === "person" && !onBehalf(actor);
/**
 * A contact: someone outside the org talking to an app's agents (a WhatsApp
 * customer), or an agent working for one.
 */
export const contacts = (actor: Actor): boolean =>
  actor.kind === "contact" || (!!behalf(actor) && contacts(behalf(actor)!));
/**
 * Whoever calls a public, stateless interface (a public MCP server's tools)
 * without being anyone: `{ kind: "public" }`. They read only what's let to
 * the public, and write nothing. An outside call with no actor at all is
 * still no one, never this.
 */
export const publicCallers = (actor: Actor): boolean => actor.kind === "public";
/** People, and contacts: what an Action opened to contacts allows (and their agents). */
export const peopleOrContacts = (actor: Actor): boolean => people(actor) || contacts(actor);
