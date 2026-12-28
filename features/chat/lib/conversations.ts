/**
 * Conversations as chat's tools tell an agent of them (`list_conversations`,
 * `read_conversation`): a line each, short, people by name.
 */
import type { Message } from "../collections/message.ts";
import { textTold } from "./message.ts";
import type { Thread } from "../collections/thread.ts";
import { idsIn, nameOf, withNames } from "../../spaces/contract.ts";

/** A conversation as `thread.recent` answers: with what it opens and ends with. */
export type Recent = Thread & { first?: string; last?: string };

/** At most `most` characters of `text`, on one line. */
export const gist = (text: string | undefined, most = 140) => {
  const flat = (text ?? "").replace(/\s+/g, " ").trim();
  return flat.length > most ? `${flat.slice(0, most - 1).trimEnd()}…` : flat;
};

/** "2026-10-29 21:04" from an ISO time. */
export const when = (at: string | undefined) => at ? at.slice(0, 16).replace("T", " ") : "";

/** Whom messages name, for `namesFor`: who wrote them, to whom, and ids in what they say. */
export const namedIn = (messages: Message[]): string[] =>
  messages.flatMap((m) => [
    m.from,
    ...(m.to ?? []),
    ...(m.held?.for ? [m.held.for] : []),
    ...idsIn(m.text ?? ""),
  ]);

/**
 * A message as a line of a transcript: when, who to whom, what it says and
 * carries (where a reply went, for one held elsewhere); people by `names`
 * (in what it says too).
 */
export function line(m: Message, names: Record<string, string> = {}): string {
  const to = m.to?.length ? ` → ${m.to.map((who) => nameOf(who, names)).join(", ")}` : "";
  const files = m.files?.length
    ? ` [${
      m.files.map((f) => f.transcript ? `voice: ${gist(f.transcript, 400)}` : f.name).join("; ")
    }]`
    : "";
  const said = textTold(m, m.held?.for ? nameOf(m.held.for, names) : undefined) ?? "";
  const text = m.held ? said : withNames(said.trim(), names);
  return `[${when(m.at)}] ${nameOf(m.from, names)}${to}: ${text}${files}`;
}

/** What a conversation code made is, beside its title: a chat's staff notes, what was held from one. */
export const kindOf = (t: Pick<Thread, "about" | "held">) =>
  t.about ? ` (staff notes about ${t.about})` : t.held ? ` (held from ${t.held.from})` : "";

/** Another space, by its id (your context lists them). */
export type In = string;
