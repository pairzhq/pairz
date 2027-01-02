/**
 * Whose a new card is, where more than one space sees its workflow: asked in the
 * org, where there's no space to go by. One of the spaces, several, or all of
 * them, of those the person may add to.
 */
import type { ReactNode } from "react";
import { Icon } from "pairz/web";
import { ALL, mayIn, type Place, type Seen, sees, spacesOn } from "pairz/features/spaces/contract";
import { placeName } from "pairz/features/spaces/web";
import type { Workflow } from "../../contract.ts";
import { type AllRights, rightsOn } from "./load.ts";
import { ManyPicker } from "./pickers.tsx";
import { say } from "./words.ts";

/** The spaces a card may be for: each by its name, and whether it may be for all that see the workflow. */
export type Whose = { spaces: { _id: string; name: string }[]; all: boolean };

/** Those of a workflow's spaces the person may make cards for. */
export const whoseOn = (workflow: Workflow, places: Place[], rights?: AllRights): Whose => ({
  spaces: places.filter((p) =>
    p.kind !== "personal" && mayIn(p, "write") && sees(workflow.in, p._id)
  )
    .map((p) => ({ _id: p._id, name: placeName(p) })),
  all: rightsOn(rights, workflow.in).whole,
});

/** Whose a card made at a place is, before anyone says: the space's; in the org, the only one it may be. */
export const startsAs = (place: string, whose: Whose): Seen | undefined =>
  place !== ALL
    ? [place]
    : whose.spaces.length === 1 && !whose.all
    ? [whose.spaces[0]._id]
    : undefined;

/** The button that says whose, and the choices. */
export function WhosePicker(
  { workflow, whose, value, onChange }: {
    workflow: Workflow;
    whose: Whose;
    value?: Seen;
    onChange(own: Seen | undefined): void;
  },
): ReactNode {
  const all = value?.join() === workflow.in.join();
  const chosen = all ? [ALL] : spacesOn(value ?? []);
  const names = whose.spaces.filter((space) => chosen.includes(space._id)).map((s) => s.name);
  return (
    <ManyPicker
      label={say("whose")}
      search={whose.spaces.length > 8 ? say("findSpace") : undefined}
      options={[
        ...whose.spaces.map((space) => ({ value: space._id, label: space.name })),
        ...(whose.all ? [{ value: ALL, label: say("whoseAll") }] : []),
      ]}
      value={chosen}
      onChange={(next) => {
        const added = next.find((one) => !chosen.includes(one));
        if (added === ALL) return onChange(workflow.in);
        const spaces = next.filter((one) => one !== ALL);
        onChange(spaces.length ? spaces.sort() : undefined);
      }}
      trigger={(props) => (
        <button
          type="button"
          className="card-prop"
          data-empty={!value || undefined}
          {...props}
        >
          <span>{all ? say("whoseAll") : names.join(", ") || say("whoseNone")}</span>
          <Icon name="chevron-down" size={14} />
        </button>
      )}
    />
  );
}
