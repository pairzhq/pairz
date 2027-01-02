/**
 * The org's page, by space: over what a tab lists (one that says `bySpace`), a choice of a space
 * to show what that one sees, kept in the address (`&space=`), as the View hears it (hint
 * `space`). Personal spaces come last, those their viewer can open: nothing of theirs is listed
 * until one is chosen.
 */
import type { ReactNode } from "react";
import { Picker } from "../../../../hosts/web/mod.ts";
import { useSeeing } from "./seeing.ts";
import { say } from "./words.ts";

/** Past this many, the choice has a search. */
const SEARCHED = 8;

export function BySpace(
  { space, onChange }: { space?: string; onChange(space?: string): void },
): ReactNode {
  const known = useSeeing();
  const spaces = known?.spaces;
  // With one space, there's nothing to choose.
  if (!spaces || ((!known.several || spaces.length < 2) && !space)) return null;
  const last = (one: (typeof spaces)[number]) => one.kind === "personal" ? 2 : one.archived ? 1 : 0;
  const options = [
    { value: "", label: say("seenAll") },
    ...[...spaces].sort((a, b) => last(a) - last(b)).map((one) => ({
      value: one._id,
      label: one.archived ? say("nameArchived", { name: one.called }) : one.called,
    })),
  ];
  return (
    <div className="by-space">
      <Picker
        label={say("bySpace")}
        size="sm"
        search={options.length > SEARCHED}
        value={space ?? ""}
        options={space && !spaces.some((one) => one._id === space)
          ? [...options, { value: space, label: say("seenUnseen", { count: 1 }) }]
          : options}
        onChange={(next) => onChange(next || undefined)}
      />
    </div>
  );
}
