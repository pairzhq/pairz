/**
 * What's said of who sees something, on a page: a list (seen.ts) in a few words ("Alpha, Beta",
 * "All but HR"), by the names of the spaces its reader sees, never of those they don't; and what
 * choosing it is, as they choose: a draft of the list, whether it's theirs to change, and who it
 * adds and leaves out.
 *
 * The names come from one View (`seen.spaces`), read once for every label on the page
 * (`useSeeing`), so a list of a hundred rows reads no more than one.
 */
import { type ReactNode, useMemo } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { useSharedOutput } from "../../../../hosts/web/mod.ts";
import type { Reached } from "../../contract.ts";
import type { Seeing } from "../../collections/space.ts";
import { namesIn } from "../names.ts";
import {
  ALL,
  GUESTS,
  isPersonal,
  only,
  OUT,
  type Seen,
  sees,
  spacesOn,
  tidy,
  without,
} from "../seen.ts";
import { bySpace, listed, ownersOf, spaceName } from "./who.ts";
import { say } from "./words.ts";

/** The spaces its reader sees, as they're called, what they may do in each, and of all of them. */
export type Spaces = Seeing & {
  spaces: (Reached & { called: string; mine: boolean })[];
};

/** The View behind every label and control (kind `seen.spaces`): data, not drawn. */
export const seenSpacesView = (_: unknown, ctx: ViewContext<unknown>): Spaces | undefined => {
  const me = ctx.viewer?.name;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const seeing = ctx.db.collection("space").query<Seeing>("seeing", {}).value;
  if (!spaces || !seeing) return undefined;
  const names = namesIn(ctx, ownersOf(spaces, me));
  return {
    ...seeing,
    spaces: bySpace(spaces).map((space) => ({
      ...space,
      called: spaceName(space, me, names),
      mine: space.kind === "personal" && space.owner === me,
    })),
  };
};

/** Spaces its reader isn't in that they're told the names of all the same, by what's shown. */
export type Told = { _id: string; name: string }[];

/** The spaces to say who sees things by, with those it's told (`told`); none until they're read. */
export function useSeeing(told: Told = []): Spaces | undefined {
  const known = useSharedOutput("seen.spaces") as Spaces | undefined;
  const key = told.map((space) => `${space._id} ${space.name}`).join("\n");
  return useMemo(() => {
    const more = told.filter(({ _id }) => known && !known.spaces.some((one) => one._id === _id));
    return known && more.length
      ? {
        ...known,
        spaces: [
          ...known.spaces,
          ...more.map(({ _id, name }) => ({
            _id,
            name,
            kind: "shared",
            can: [],
            called: name,
            mine: false,
          })),
        ].sort((a, b) =>
          Number(b.kind === "personal") - Number(a.kind === "personal") ||
          a.called.localeCompare(b.called, undefined, { sensitivity: "base" })
        ),
      }
      : known;
  }, [known, key]);
}

/**
 * Whether there's nobody else to show something to, and so nothing to say of who sees it: its org
 * has one shared space, which does (or all do). In a Personal space, there's that one to show it to.
 */
export const alone = (list: Seen, known: Spaces): boolean =>
  !known.several && !!list.length && !list.some(isPersonal);

/** The same, for what's around a control (its heading, its field): until it's known, so it is. */
export function useAlone(list: Seen): boolean {
  const known = useSeeing();
  return !known || alone(list, known);
}

/** Spaces of a list by name, in the order they're listed, and how many its reader can't see. */
function namesOn(ids: string[], known: Spaces): { names: string[]; unseen: number } {
  const on = new Set(ids);
  const names = known.spaces.filter((space) => on.has(space._id)).map((space) => space.called);
  return { names, unseen: on.size - names.length };
}

/** The spaces a list leaves out of all of them. */
export const outOf = (list: Seen): string[] =>
  list.filter((one) => one.startsWith(OUT) && one !== OUT).map((one) => one.slice(1));

/**
 * Who a list says sees it, in a few words: `short` names two at most, `full` every one. A space
 * the reader can't see is only counted.
 */
export function seenWords(list: Seen, known: Spaces): { short: string; full: string } {
  const both = (text: string) => ({ short: text, full: text });
  if (!list.length) return both(say("seenNowhere"));
  const few = ({ names, unseen }: { names: string[]; unseen: number }) => {
    const all = unseen ? [...names, say("seenMore", { count: unseen })] : names;
    return {
      short: all.length < 3 ? all.join(", ") : `${names[0]} +${names.length + unseen - 1}`,
      full: listed(all),
    };
  };
  const named = namesOn(spacesOn(list), known);
  if (!list.includes(ALL)) {
    return named.names.length ? few(named) : both(say("seenUnseen", { count: named.unseen }));
  }
  const out = namesOn(outOf(list), known);
  const left = few(out);
  const who = out.names.length
    ? {
      short: say("seenAllBut", { spaces: left.short }),
      full: say("seenAllBut", { spaces: left.full }),
    }
    : both(out.unseen ? say("seenAllButUnseen", { count: out.unseen }) : say("seenAll"));
  const guests = (text: string) =>
    list.includes(GUESTS)
      ? say("seenWithGuests", { who: text })
      : named.names.length
      ? say("seenWithGuestsOf", { who: text, spaces: listed(named.names) })
      : text;
  return { short: guests(who.short), full: guests(who.full) };
}

/** A list as it's being chosen: all spaces, some, or one Personal space. */
export type Draft = {
  how: "all" | "some" | "personal";
  /** The spaces ticked, when it's some. */
  some: string[];
  /** Those left out, when it's all. */
  out: string[];
  /** Guests too, when it's all: everyone's, or those of these spaces. */
  guests: boolean;
  guestsOf: string[];
  /** The Personal space it may be kept in. */
  personal?: string;
};

/** A list, to choose from: what it says now. */
export function draftOf(list: Seen, known: Spaces): Draft {
  const named = spacesOn(list);
  const all = list.includes(ALL);
  const one = only(list);
  const personal = known.spaces.find((space) => space.kind === "personal" && space._id === one) ??
    known.spaces.find((space) => space.mine);
  const how = all ? "all" : one !== undefined && personal?._id === one ? "personal" : "some";
  return {
    how,
    some: how === "some" ? named : [],
    out: outOf(list),
    guests: list.includes(GUESTS),
    guestsOf: all ? named : [],
    ...(personal ? { personal: personal._id } : {}),
  };
}

/** The list a draft says; none while it names nobody. */
export function listOfDraft(draft: Draft): Seen | undefined {
  if (draft.how === "personal") return draft.personal ? [draft.personal] : undefined;
  if (draft.how === "some") return tidy(draft.some);
  return tidy([
    ALL,
    ...(draft.guests ? [GUESTS] : []),
    ...draft.out.map(without),
    ...draft.guestsOf.filter((space) => !draft.guests && !draft.out.includes(space)),
  ]);
}

/** The verb that says who sees things of a collection: managing its spaces, or writing there. */
export const verbOf = (on: string, known: Seeing): "manage" | "write" =>
  known.managed.includes(on) ? "manage" : "write";

/** The spaces the reader may show something of this collection to: shared, and in use. */
export const openTo = <S extends Reached>(on: string, known: Seeing & { spaces: S[] }): S[] =>
  known.spaces.filter((space) =>
    space.kind !== "personal" && !space.archived && space.can.includes(verbOf(on, known))
  );

/** Whether its reader may make one of these on the org's page: for all spaces, or in one of theirs. */
export function mayMake(ctx: ViewContext<ReactNode>, on: string): boolean {
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const seeing = ctx.db.collection("space").query<Seeing>("seeing", {}).value;
  return !!spaces && !!seeing && (seeing.all || openTo(on, { ...seeing, spaces }).length > 0);
}

/**
 * What of a list is the reader's to change (`seen.set`): all of it, who may in every space on it;
 * or only taking spaces they manage off what others see too (`leaves`: those). Neither: they read.
 */
export function theirs(
  list: Seen,
  on: string,
  known: Spaces,
): { whole: boolean; leaves: Spaces["spaces"] } {
  const verb = verbOf(on, known);
  const may = new Set(known.spaces.filter((s) => s.can.includes(verb)).map((s) => s._id));
  const whole = known.all ||
    (!list.includes(ALL) && !!list.length && list.every((space) => may.has(space)));
  const leaves = known.spaces.filter((space) =>
    space.kind !== "personal" && space.can.includes("manage") && sees(list, space._id) &&
    (list.includes(ALL) || list.length > 1)
  );
  return { whole, leaves: whole ? [] : leaves };
}

/**
 * What a change does, to say before it's saved: whose seeing it is new (`gains`: a list to count
 * the people of), and the names of the spaces that lose it.
 */
export function changesOf(
  before: Seen | undefined,
  after: Seen,
  known: Spaces,
): { gains?: Seen; lost: string[] } {
  const shown = (list: Seen | undefined, space: string) => !!list && sees(list, space);
  const shared = known.spaces.filter((space) => space.kind !== "personal" || !after.includes(ALL));
  const gained = shared.filter((s) => shown(after, s._id) && !shown(before, s._id));
  const lost = before
    ? shared.filter((s) => shown(before, s._id) && !shown(after, s._id)).map((s) => s.called)
    : [];
  const opens = after.includes(ALL) &&
    (!before?.includes(ALL) || (after.includes(GUESTS) && !before.includes(GUESTS)));
  return {
    ...(opens ? { gains: after } : gained.length ? { gains: gained.map((s) => s._id) } : {}),
    lost,
  };
}
