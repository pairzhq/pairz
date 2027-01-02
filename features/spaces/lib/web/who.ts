/**
 * Spaces and their members, as the web says them: a space's name (yours is
 * "Personal"), spaces in the sidebar's order, those archived apart, those
 * something can move to, who a member is (`person:ana`, `agent:maya`, a
 * space drawing on this one), what each role lets (an agent's, its own words),
 * an invitation in words, and what chat says of agents.
 */
import type { Member, Reached, Space } from "../../contract.ts";
import { nameOf } from "../names.ts";
import { say } from "./words.ts";

/** Someone, as a space's name says them: their name, else an email's name part. */
const short = (person: string, names: Record<string, string>) => {
  const name = nameOf(person, names);
  return name.includes("@") ? name.split("@")[0] : name;
};

/**
 * What a space is called where it shows: yours is "Personal"; someone
 * else's (which an org's owners and admins reach), theirs: "Bob's Personal"
 * (by name: `names`, as `namesIn` gives them).
 */
export const spaceName = (
  space: Pick<Space, "name" | "kind" | "owner">,
  viewer?: string,
  names: Record<string, string> = {},
) =>
  space.kind !== "personal"
    ? space.name
    : viewer && space.owner && space.owner !== viewer
    ? say("theirPersonal", { name: short(space.owner, names) })
    : say("personal");

/** Whose Personal spaces these are, but the viewer's: the people to name. */
export const ownersOf = (spaces: Pick<Space, "kind" | "owner">[], viewer?: string): string[] =>
  spaces.flatMap((s) => s.kind === "personal" && s.owner && s.owner !== viewer ? [s.owner] : []);

/** Whether a space is someone else's Personal one. */
export const theirsAlone = (space: Pick<Space, "kind" | "owner">, viewer?: string) =>
  space.kind === "personal" && !!viewer && !!space.owner && space.owner !== viewer;

/** Personal first, then the others by name. */
export const bySpace = <S extends Pick<Space, "name" | "kind">>(spaces: S[]): S[] =>
  [...spaces].sort((a, b) =>
    Number(b.kind === "personal") - Number(a.kind === "personal") ||
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );

/** Spaces in use, and those archived (`space.archive`), each in the sidebar's order. */
export function apart<S extends Pick<Space, "name" | "kind" | "archived">>(
  spaces: S[],
): { active: S[]; archived: S[] } {
  const sorted = bySpace(spaces);
  return {
    active: sorted.filter((s) => !s.archived),
    archived: sorted.filter((s) => s.archived),
  };
}

/** The spaces something in `from` may move to: those the person may write in, in use, but `from`. */
export const destinations = (spaces: Reached[], from?: string): Reached[] =>
  apart(spaces).active.filter((s) => s._id !== from && s.can.includes("write"));

/** Who a member is: its kind, its id, and how it shows (a person by their name). */
export type Who = { kind: "person" | "agent" | "space" | string; id: string; name: string };

/**
 * Who a member is, from its key: `person:ana`, `agent:maya`, `space:launch`
 * (a person's id may have a colon of its own: `person:google:1139…`), named
 * from `names` (as `namesIn` gives them).
 */
export function whoOf(key: string, names: Record<string, string> = {}): Who {
  const at = key.indexOf(":");
  const [kind, id] = at < 0 ? ["person", key] : [key.slice(0, at), key.slice(at + 1)];
  return { kind, id, name: kind === "person" ? nameOf(id, names) : id };
}

/** The roles a space's members have, in the order they let more, with what each lets. */
export const ROLES = [
  {
    value: "viewer",
    get label() {
      return say("roleViewer");
    },
    get lets() {
      return say("roleViewerLets");
    },
  },
  {
    value: "editor",
    get label() {
      return say("roleEditor");
    },
    get lets() {
      return say("roleEditorLets");
    },
  },
  {
    value: "manager",
    get label() {
      return say("roleManager");
    },
    get lets() {
      return say("roleManagerLets");
    },
  },
] as const;

/**
 * The roles an agent works in (never manager), editor first, each with what
 * it lets: an editor answers chats there and adds to what's there; a viewer
 * only reads it, for chats where it's an editor. Labels are read when shown,
 * so they follow the app's words.
 */
export const AGENT_ROLES: readonly [
  { readonly value: "editor"; readonly label: string; readonly lets: string },
  { readonly value: "viewer"; readonly label: string; readonly lets: string },
] = [
  {
    value: "editor",
    get label() {
      return say("roleEditor");
    },
    get lets() {
      return say("agentEditorLets");
    },
  },
  {
    value: "viewer",
    get label() {
      return say("roleViewer");
    },
    get lets() {
      return say("agentViewerLets");
    },
  },
] as const;

/** A role with its article, as a sentence says it: "an editor", "a viewer". */
export const aRole = (role: string) => {
  const name = roleName(role).toLowerCase();
  return say(/^[aeiou]/.test(name) ? "anRole" : "aRole", { role: name });
};

/** What looks like an email address (the server says for sure). */
export const EMAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** The addresses typed to invite: one, or several between commas, semicolons or spaces. */
export const addressesOf = (typed: string) => typed.split(/[\s,;]+/).filter(Boolean);

/** Several, as a sentence lists them: "a", "a and b", "a, b and c". */
export const listed = (items: string[]) =>
  items.length < 2
    ? items.join("")
    : items.length === 2
    ? say("listPair", { first: items[0], second: items[1] })
    : say("listMore", { rest: items.slice(0, -1).join(", "), last: items.at(-1)! });

/**
 * What inviting did, in words that never say whether an address has an
 * account here: nobody knows that until they accept.
 */
export const invitedNote = (emails: string[]) =>
  say(emails.length === 1 ? "invitedOne" : "invitedMany", { emails: listed(emails) });

/** A role, as people say it. */
export const roleName = (role: string) =>
  ROLES.find((r) => r.value === role)?.label ?? role[0]?.toUpperCase() + role.slice(1);

/** The agents among them. */
export const agentsIn = (members: Member[]) =>
  members.filter((m) => whoOf(m.member).kind === "agent");

/** The people among them. */
export const peopleIn = (members: Member[]) =>
  members.filter((m) => whoOf(m.member).kind === "person");

/** What chat's `thread.agents` says of an agent: what it's shown as, does, and where it belongs. */
export type AgentShown = { name?: string; icon?: string; description?: string; in?: string };

/** Who answers in a space, as `thread.agents` says, and what each agent asked about is. */
export type Roster = { here: string[]; default: string[]; agents: Record<string, AgentShown> };
