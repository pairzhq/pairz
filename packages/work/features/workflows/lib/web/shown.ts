/**
 * Workflows as their web front end says them, pure (so tested): a label's hue
 * (the same label is the same colour everywhere), a due date against today
 * (overdue, today, soon), who someone is (people by their profiles' names,
 * agents by the name they're shown as, with their emoji), a value of the
 * workflow's own fields, what a filter keeps, and a workflow's cards by column,
 * with moves still on their way shown where they're going.
 */
import { ALL, nameOf, OUT, type Seen, sees } from "pairz/features/spaces/contract";
import { formatNumber } from "pairz/web/words";
import type { Card, Column, FieldValue, Links, Workflow, WorkflowField } from "../../contract.ts";
import { optionOf } from "../workflow-fields.ts";
import { countSaid } from "../cards.ts";
import { fold } from "../columns.ts";
import { daysUntil } from "../dates.ts";
import { shownIn } from "../order.ts";
import { say } from "./words.ts";

/** How many hues labels take (see style.css: `--board-hue-0` … `-7`). */
export const HUES = 8;

/** A label's hue: from its letters, so it's the same wherever it shows. */
export function hueOf(label: string): number {
  let h = 0;
  for (const c of label.trim().toLowerCase()) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h % HUES;
}

/** A due date as a card shows it: its words, how pressing it is, and the date in full. */
export type DueShown = {
  text: string;
  tone: "overdue" | "today" | "soon" | "later" | "done";
  title: string;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Nov 2", or "Nov 2, 2027" in another year than `today`'s. */
export function dayOf(due: string, today: string): string {
  const [y, m, d] = due.split("-").map(Number);
  const year = Number(today.slice(0, 4));
  return `${MONTHS[m - 1]} ${d}${y !== year ? `, ${y}` : ""}`;
}

export function dueShown(due: string, today: string, done = false): DueShown {
  const days = daysUntil(due, today);
  const day = dayOf(due, today);
  const title = days === 0
    ? "Due today"
    : days > 0
    ? `Due in ${days} day${days === 1 ? "" : "s"}`
    : `${-days} day${days === -1 ? "" : "s"} overdue`;
  if (done) return { text: day, tone: "done", title: `Was due ${day}` };
  if (days < 0) {
    return { text: `Overdue · ${days === -1 ? "yesterday" : day}`, tone: "overdue", title };
  }
  if (days === 0) return { text: "Today", tone: "today", title };
  if (days === 1) return { text: "Tomorrow", tone: "soon", title };
  return { text: day, tone: days <= 3 ? "soon" : "later", title };
}

/** Someone a card can go to: their key, name, and an agent's emoji. */
export type Someone = {
  key: string;
  kind: "person" | "agent";
  name: string;
  icon?: string;
  /** A quieter line: a person's email, an agent's role. */
  note?: string;
  /** The spaces they're in, and the org (`*`), when they're one of its people. */
  in?: string[];
};

/** What chat's `thread.agents` says of agents: how each shows. */
export type Team = {
  here: string[];
  default: string[];
  agents: Record<string, { name?: string; icon?: string; description?: string }>;
};

/** Names by person id, as their profiles say them (Pairz's `namesIn`). */
export type Names = Record<string, string>;

/**
 * A person's id as a name: their profile's; else an email's first part, or
 * the id itself when it reads as a name (a sign-in's id never does).
 */
export const personName = (id: string, names: Names = {}) =>
  names[id] ?? (/^[^:@\s]+@/.test(id) ? id.split("@")[0] : nameOf(id, names));

/** Who `key` (`person:ana`, `agent:north`) is, as shown. */
export function someoneOf(key: string, team?: Team, me?: string, names?: Names): Someone {
  const at = key.indexOf(":");
  const kind = key.slice(0, at) === "agent" ? "agent" : "person";
  const id = key.slice(at + 1);
  if (kind === "agent") {
    const agent = team?.agents[id];
    return {
      key,
      kind,
      name: agent?.name || id,
      ...(agent?.icon ? { icon: agent.icon } : {}),
    };
  }
  const name = personName(id, names);
  return {
    key,
    kind,
    name: id === me ? `${name} (you)` : name,
    ...(/^[^:@\s]+@/.test(id) ? { note: id } : {}),
  };
}

/** Whether someone is in a space on this list, as far as what's read says: a card it has goes to them. */
export function among(list: Seen, { in: where = [], kind }: Someone): boolean {
  const spaces = where.filter((space) => space !== ALL);
  if (spaces.some((space) => list.includes(space))) return true;
  if (!list.includes(ALL)) return false;
  // All spaces: everyone in the org, but those only in what's left out; agents, by their spaces.
  return spaces.some((space) => sees(list, space) && (kind === "agent" || where.includes(ALL))) ||
    (where.includes(ALL) && (!list.includes(OUT) || !spaces.length));
}

/**
 * Who cards here can go to: the space's people (you first) then its agents,
 * by name; and anyone a card already has who's no longer there, kept.
 */
export function peopleOf(
  members: { space?: string; member: string; role?: string }[],
  team: Team | undefined,
  me?: string,
  also: string[] = [],
  names?: Names,
): Someone[] {
  const keys = [...new Set([...members.map((m) => m.member), ...also])]
    .filter((k) => k.startsWith("person:") || k.startsWith("agent:"));
  const where = new Map<string, string[]>();
  for (const { space, member, role } of members) {
    if (space && !(space === ALL && role === "guest")) {
      where.set(member, [...where.get(member) ?? [], space]);
    }
  }
  const all = keys.map((k) => ({
    ...someoneOf(k, team, me, names),
    ...(where.has(k) ? { in: where.get(k)! } : {}),
  }));
  const rank = (s: Someone) => s.kind === "person" ? (s.key === `person:${me}` ? 0 : 1) : 2;
  return all.sort((a, b) =>
    rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );
}

/** A card's value for a field as it's read: a choice by its name, a link by its site. */
export function valueShown(field: WorkflowField, value: FieldValue, today: string): string {
  switch (field.type) {
    case "number":
      return formatNumber(Number(value), { maximumFractionDigits: 20 });
    case "date":
      return dayOf(String(value), today);
    case "choice": {
      const option = optionOf(field, value);
      return option.removed ? say("oldChoice", { name: option.name }) : option.name;
    }
    case "checkbox":
      return value ? say("yes") : say("no");
    case "link":
      return String(value).replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
    // What it points to isn't a value of the card's: its links are (`linkShown`).
    case "card":
    case "text":
      return String(value);
  }
}

/** How many of its own fields a card shows on the board. */
const ON_TILE = 2;

/** What a link shows: the card it points to, or that there's one they can't see. */
export const linkShown = (link: Links["to"][number]) => link.card?.title ?? say("unseenCard");

/** What a card shows of its workflow's fields: the first it has a value for (a box, once ticked). */
export const onTile = (
  fields: WorkflowField[],
  card: Pick<Card, "fields">,
  today: string,
  links: Links["to"] = [],
): { field: WorkflowField; text: string }[] =>
  fields.flatMap((field) => {
    if (field.type === "card") {
      const its = links.filter((link) => link.field === field.id);
      return its.length
        ? [{ field, text: linkShown(its[0]) + (its.length > 1 ? ` +${its.length - 1}` : "") }]
        : [];
    }
    const value = card.fields?.[field.id];
    return value === undefined || value === false
      ? []
      : [{ field, text: valueShown(field, value, today) }];
  }).slice(0, ON_TILE);

/**
 * What the board is filtered by: words, owners (`none` for nobody), labels,
 * its own choices and checkboxes (`<field>:<option>`, `<field>:yes`), and, in the org, the spaces
 * cards are for.
 */
export type Filters = {
  search: string;
  assignees: string[];
  labels: string[];
  fields: string[];
  spaces: string[];
};

export const NO_FILTERS: Filters = {
  search: "",
  assignees: [],
  labels: [],
  fields: [],
  spaces: [],
};

export const filtering = (f: Filters) =>
  !!f.search.trim() ||
  [f.assignees, f.labels, f.fields, f.spaces].some((chosen) => chosen.length > 0);

/** A choice or a checkbox of a card's, as filters name it: one not ticked is `no`. */
const picked = (field: WorkflowField, card: Card) =>
  `${field.id}:${
    field.type === "checkbox" ? card.fields?.[field.id] ? "yes" : "no" : card.fields?.[field.id]
  }`;

/** What a workflow can be filtered by among its own fields, each with how many cards have it. */
export function fieldFilters(fields: WorkflowField[], cards: Card[]) {
  return fields.flatMap((field) => {
    const has = (value: string) => cards.filter((c) => picked(field, c) === value).length;
    const options = field.type === "checkbox"
      ? [{ id: "yes", name: say("yes") }, { id: "no", name: say("no") }]
      : field.type === "choice"
      ? field.options ?? []
      : [];
    return options.map((option) => ({
      value: `${field.id}:${option.id}`,
      label: option.removed ? say("oldChoice", { name: option.name }) : option.name,
      group: field.name,
      count: has(`${field.id}:${option.id}`),
      old: !!option.removed,
    })).filter((o) => !o.old || o.count);
  });
}

/** The filters that still mean something: not on a field, or an option, that's gone since. */
export const standing = (f: Filters, fields: WorkflowField[], cards: Card[]): Filters => {
  const there = new Set(fieldFilters(fields, cards).map((o) => o.value));
  return f.fields.every((v) => there.has(v))
    ? f
    : { ...f, fields: f.fields.filter((v) => there.has(v)) };
};

/**
 * Whether a card shows under the filters: every word in it, one of the
 * owners, one of the labels, and for each field filtered by, one of what's
 * chosen there.
 */
export function kept(
  card: Card,
  f: Filters,
  names: (key: string) => string = (k) => k,
  fields: WorkflowField[] = [],
): boolean {
  if (f.spaces.length && !f.spaces.some((space) => sees(card.own, space))) return false;
  if (f.assignees.length && !f.assignees.includes(card.assignee ?? "none")) return false;
  if (
    f.labels.length &&
    !card.labels?.some((l) => f.labels.some((wanted) => fold(wanted) === fold(l)))
  ) return false;
  for (const field of fields) {
    if (!f.fields.some((v) => v.startsWith(`${field.id}:`))) continue;
    if (!f.fields.includes(picked(field, card))) return false;
  }
  const words = fold(f.search).split(" ").filter(Boolean);
  if (!words.length) return true;
  const text = fold(
    [
      card.title,
      card.description ?? "",
      ...(card.labels ?? []),
      card.assignee ? names(card.assignee) : "",
      ...fields.flatMap((field) => {
        const value = card.fields?.[field.id];
        if (value === undefined || field.type === "checkbox") return [];
        return [field.type === "choice" ? optionOf(field, value).name : String(value)];
      }),
    ]
      .join(" "),
  );
  return words.every((w) => text.includes(w));
}

/** Every label on a workflow's cards, once each (as first written), most used first. */
export function labelsOn(cards: Card[]): { label: string; count: number }[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const card of cards) {
    for (const label of card.labels ?? []) {
      const key = fold(label);
      const seen = counts.get(key);
      if (seen) seen.count++;
      else counts.set(key, { label, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** A move on its way: where a card is going, until the workflow says it's there. */
export type Pending = Record<string, { column: string; order: number }>;

/** A workflow's cards by column, as each shows them, with pending moves applied (cards of no column, last). */
export function byColumn(
  workflow: Workflow,
  cards: Card[],
  pending: Pending = {},
): Map<string, Card[]> {
  const placed = cards.map((c) => pending[c._id] ? { ...c, ...pending[c._id] } : c);
  const columns = new Map<string, Card[]>(workflow.columns.map((c) => [c.id, []]));
  for (const card of placed) {
    (columns.get(card.column) ?? columns.get(workflow.columns[0]?.id ?? "") ?? []).push(card);
  }
  return new Map(workflow.columns.map((c) => [c.id, shownIn(c, columns.get(c.id) ?? [])]));
}

/** Whether a column's cards are done: there, a past due date isn't overdue. */
export const isDone = (column: Column) => column.stage === "done";

/** A Markdown description, as a card's mark says it: whether it says anything. */
export const says = (card: Pick<Card, "description">) => !!card.description?.trim();

/** A workflow's card count, as words: "1 card", "12 cards", "50+ cards" with older ones not shown. */
export const counted = (n: number, more = false) =>
  `${countSaid(n, more)} card${n === 1 && !more ? "" : "s"}`;
