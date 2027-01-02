/**
 * Choosing who sees something, the same in its dialog (`SeenBy`) and where it's made
 * (`SeenPick`): all spaces, and new ones (who runs the org), less those left out, its guests too
 * when it says so; some spaces; or one Personal space. In both of the first two a ticked space
 * sees it. Only spaces where the person may say so are offered.
 */
import { type ReactNode, useEffect, useId, useState } from "react";
import { Checkbox, Input, message, Radio } from "../../../../hosts/web/mod.ts";
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Seen } from "../seen.ts";
import { ALL } from "../seen.ts";
import { changesOf, type Draft, openTo, outOf, type Spaces } from "./seeing.ts";
import { listed } from "./who.ts";
import { say } from "./words.ts";

/** What's said of guests: whether it may be opened to them (false: never), and what that means. */
export type Guests = boolean | string;

/** Past this many spaces, a search shows. */
const SEARCHED = 8;

/** A list with one put on it, or taken off. */
const put = (list: string[], one: string, on: boolean) =>
  on ? [...list, one] : list.filter((each) => each !== one);

export function SeenChoices(
  { on, known, draft, onChange, guests = true, which, before }: {
    on: string;
    known: Spaces;
    draft: Draft;
    onChange(draft: Draft): void;
    guests?: Guests;
    /** Whether it's only for all spaces, or only for some. */
    which?: "all" | "some";
    /** What it says now, when it's there already: its spaces' own guests may stay. */
    before?: Seen;
  },
): ReactNode {
  const name = useId();
  const open = openTo(on, known);
  const personal = known.spaces.find((space) => space._id === draft.personal);
  const choose = (how: Draft["how"]) => onChange({ ...draft, how });
  const readOnly = known.spaces.some((space) =>
    space.kind !== "personal" && !space.archived && !open.includes(space)
  );
  return (
    <div className="seen-choices">
      <div role="radiogroup" aria-label={say("seenBy")} className="seen-how">
        <Radio
          name={name}
          checked={draft.how === "all"}
          disabled={!known.all || which === "some"}
          onChange={() => choose("all")}
          label={
            <Said
              what={say("seenAllNew")}
              why={!known.all ? say("seenAllWho") : which === "some" ? say("seenSomeOnly") : ""}
            />
          }
        />
        <Radio
          name={name}
          checked={draft.how === "some"}
          disabled={!open.length || which === "all"}
          onChange={() => choose("some")}
          label={<Said what={say("seenSome")} why={which === "all" ? say("seenAllOnly") : ""} />}
        />
        {personal
          ? (
            <Radio
              name={name}
              checked={draft.how === "personal"}
              onChange={() => choose("personal")}
              label={<Said what={personal.mine ? say("seenOnlyYou") : personal.called} />}
            />
          )
          : null}
      </div>
      {draft.how === "personal" ? null : (
        <SpaceTicks
          label={say(draft.how === "all" ? "seenLeaveOut" : "seenWhich")}
          spaces={draft.how === "all"
            ? known.spaces.filter((space) => space.kind !== "personal")
            : known.spaces.filter((space) =>
              open.includes(space) || (space.kind !== "personal" && before?.includes(space._id))
            )}
          ticked={(space) =>
            draft.how === "all" ? !draft.out.includes(space) : draft.some.includes(space)}
          onTick={(space, ticked) =>
            onChange(
              draft.how === "all"
                ? { ...draft, out: put(draft.out, space, !ticked) }
                : { ...draft, some: put(draft.some, space, ticked) },
            )}
        />
      )}
      {draft.how === "some" && readOnly ? <p className="seen-note">{say("seenOthers")}</p> : null}
      {draft.how === "all" ? <GuestsToo {...{ known, draft, onChange, guests, before }} /> : null}
    </div>
  );
}

/** What a choice is, and, under it, what it means or why it isn't theirs. */
export const Said = ({ what, why }: { what: ReactNode; why?: ReactNode }): ReactNode => (
  <span className="seen-said">
    {what}
    {why ? <small>{why}</small> : null}
  </span>
);

/** The spaces, each with its tick; a search over many. */
function SpaceTicks(
  { label, spaces, ticked, onTick }: {
    label: string;
    spaces: Spaces["spaces"];
    ticked(space: string): boolean;
    onTick(space: string, ticked: boolean): void;
  },
): ReactNode {
  const [words, setWords] = useState("");
  const typed = words.trim().toLowerCase();
  const shown = spaces.filter((space) => space.called.toLowerCase().includes(typed));
  if (!spaces.length) return null;
  return (
    <fieldset className="seen-spaces">
      <legend>{label}</legend>
      {spaces.length > SEARCHED
        ? (
          <Input
            icon="search"
            type="search"
            aria-label={say("searchSpaces")}
            placeholder={say("searchSpaces")}
            autoComplete="off"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )
        : null}
      <div className="seen-ticks">
        {shown.map((space) => (
          <Checkbox
            key={space._id}
            label={space.called}
            checked={ticked(space._id)}
            onChange={(event) => onTick(space._id, event.target.checked)}
          />
        ))}
        {shown.length
          ? null
          : <p className="seen-note">{say("noSpaceNamed", { search: words.trim() })}</p>}
      </div>
    </fieldset>
  );
}

/** Under all spaces: whether guests see it too, or those of a space that had it already. */
function GuestsToo(
  { known, draft, onChange, guests, before }: {
    known: Spaces;
    draft: Draft;
    onChange(draft: Draft): void;
    guests: Guests;
    before?: Seen;
  },
): ReactNode {
  const had = known.spaces.filter((space) =>
    space.kind !== "personal" && before?.includes(space._id) && !draft.out.includes(space._id)
  );
  return (
    <div className="seen-guests">
      <Checkbox
        checked={draft.guests && guests !== false}
        disabled={guests === false}
        onChange={(event) => onChange({ ...draft, guests: event.target.checked })}
        label={
          <Said
            what={say("seenGuestsToo")}
            why={guests === false
              ? say("seenNoGuests")
              : typeof guests === "string"
              ? guests
              : say("seenGuestsMean")}
          />
        }
      />
      {guests === false || draft.guests ? null : had.map((space) => (
        <Checkbox
          key={space._id}
          label={say("seenGuestsOf", { space: space.called })}
          checked={draft.guestsOf.includes(space._id)}
          onChange={(event) =>
            onChange({
              ...draft,
              guestsOf: put(draft.guestsOf, space._id, event.target.checked),
            })}
        />
      ))}
    </div>
  );
}

/** What a change does, in a line: who sees it from then on (counted by the server), and who no longer does. */
export function SeenChange(
  { call, known, before, after }: {
    call: ViewContext<ReactNode>["call"];
    known: Spaces;
    before?: Seen;
    after: Seen;
  },
): ReactNode {
  const { gains, lost } = changesOf(before, after, known);
  const key = gains?.join();
  const [counted, setCounted] = useState<{ key: string; people: number; guests: number }>();
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!gains || !key) return;
    let current = true;
    setError(undefined);
    call<{ people: number; guests: number }>("seen.count", { in: gains }).then(
      (found) => current && setCounted({ key, ...found }),
      (e) => current && setError(message(e)),
    );
    return () => {
      current = false;
    };
  }, [key]);
  const found = counted?.key === key ? counted : undefined;
  const parts = [
    ...(gains && found ? [gainsSaid(gains, found, known)] : []),
    ...(lost.length ? [say("seenLost", { count: lost.length, spaces: listed(lost) })] : []),
  ];
  return (
    <p className="seen-change" aria-live="polite">
      {error ?? (gains && !found ? say("seenCounting") : parts.join(" "))}
    </p>
  );
}

/** "Beta's 12 people will see it, 2 of them guests." */
function gainsSaid(
  gains: Seen,
  { people, guests }: { people: number; guests: number },
  known: Spaces,
): string {
  if (gains.includes(ALL)) {
    return say(outOf(gains).length ? "seenGainsMost" : "seenGainsAll", {
      count: people - guests,
      guests: guests ? say("seenAndGuests", { count: guests }) : "",
    });
  }
  const spaces = known.spaces.filter((space) => gains.includes(space._id));
  const own = spaces.length === 1 && spaces[0].mine;
  if (own) return say("seenGainsYou");
  return say("seenGains", {
    count: people,
    spaces: listed(spaces.map((space) => space.called)),
    guests: guests ? say("seenOfThemGuests", { count: guests }) : "",
  });
}
