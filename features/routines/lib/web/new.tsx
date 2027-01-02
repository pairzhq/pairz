/**
 * A new routine in a space, or, on the org's page (`"*"`), for whom they say: the form, starting from what's usual (every
 * weekday at nine, where the person is; the default responder
 * there), or from an example. In a dialog of the tab's own, or the command
 * palette's (kind `routine.new`, item `{ _id }`, the space or `"*"`). And the form for
 * another feature's page, which says what starts it (kind `routine.form`,
 * item `{ _id }`, the routine to change, if there's one;
 * `RoutineFormHints`, contract.ts).
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { go, Notice, Skeleton, useOutputs } from "../../../../hosts/web/mod.ts";
import type { Team } from "../../../chat/contract.ts";
import type { Listed, Starts } from "../../collections/routine.ts";
import type { RoutineFormHints } from "../../contract.ts";
import { askedOf } from "../places.ts";
import { localZone } from "../schedule.ts";
import { type Pickable, RoutineForm } from "./form.tsx";
import { type Draft, draftOf, type Example, picking, routinePath } from "./routines.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";
import { ALL, only, type Place, type Seen } from "../../../spaces/contract.ts";
import { SeenPick } from "../../../spaces/contract.web.ts";

/** The agents answering in a space, as the form picks them. */
export const pickable = (team: Team): Pickable[] =>
  team.here.map((id) => ({
    id,
    name: team.agents[id]?.name || id,
    ...(team.agents[id]?.icon ? { icon: team.agents[id].icon } : {}),
  }));

/** What a new routine starts from: the default responder there, asked nothing yet. */
const blank = (team: Team, more: Partial<Draft> = {}): Draft => ({
  name: "",
  does: "ask",
  text: "",
  agent: team.default.find((a) => team.here.includes(a)) ?? team.here[0] ?? "",
  tool: "",
  input: "",
  routine: "",
  post: "same",
  ...more,
});

/** Who answers, the routines there are, and what may start one. */
type Has = { team: Team; others: Listed[]; starts: Starts[] };

/** What the form reads of the places a routine is for (what each of them has), live. */
function readOf(ctx: ViewContext<ReactNode>, places: string[]): Has | undefined {
  const teams = places.map((place) =>
    ctx.db.collection("thread").query<Team>("agents", { in: place }).value
  );
  const routines = places.map((place) =>
    ctx.db.collection("routine").query<Listed[]>("list", { in: place }).value
  );
  const starts = ctx.db.collection("routine").query<Starts[]>("starts", {}).value;
  const [team] = teams;
  const [others] = routines;
  if (!team || !others || !starts) return undefined;
  if (!teams.every((one) => !!one) || !routines.every((one) => !!one)) return undefined;
  return {
    team: { ...team, here: team.here.filter((a) => teams.every((one) => one!.here.includes(a))) },
    others: others.filter((r) => routines.every((one) => one!.some((o) => o._id === r._id))),
    starts,
  };
}

/** What a routine seen by a list (`hints.in`) may use (kind `routine.has`): data, for its form. */
export const routineHasView = (_: unknown, ctx: ViewContext<ReactNode>): Has | undefined => {
  const spaces = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  if (!spaces) return undefined;
  const inUse = spaces.filter((s) => s.kind !== "personal" && !s.archived).map((s) => s._id);
  return readOf(ctx, askedOf(ctx.hints.in as Seen, inUse));
};

/** A new routine for a space; on the org's page, who it's for is said first. */
export function NewRoutine(
  { ctx, space, example, done }: {
    ctx: ViewContext<ReactNode>;
    /** Whose page it's made on: a space's, or the org's (`"*"`). */
    space: string;
    example?: Example;
    done(routine: string): void;
  },
): ReactNode {
  const org = space === ALL;
  const [seen, setSeen] = useState<Seen | undefined>(org ? undefined : [space]);
  // The last list there was: what's written stays while they say it again.
  const [asked, setAsked] = useState(seen);
  const { values: [here] } = useOutputs(
    asked ? [{ kind: "routine.has", hints: { in: asked } }] : [],
  ) as { values: (Has | undefined)[] };
  return (
    <>
      {org
        ? (
          <SeenPick
            ctx={ctx}
            on="routine"
            value={seen}
            note={say("runsIn")}
            onChange={(list) => {
              setSeen(list);
              if (list) setAsked(list);
            }}
          />
        )
        : null}
      {here
        ? (
          <RoutineForm
            space={org ? seen ?? [] : space}
            several={org && only(seen ?? []) === undefined}
            was={blank(here.team, { name: example?.name ?? "", text: example?.text ?? "" })}
            when={{ ...picking(localZone()), ...example?.when }}
            agents={pickable(here.team)}
            others={here.others}
            starts={here.starts}
            call={ctx.call}
            done={done}
          />
        )
        : !asked
        ? null
        : (
          <div aria-busy="true">
            <Skeleton height={360} radius="xl" />
          </div>
        )}
    </>
  );
}

const style = <style href="routines-web" precedence="pairz">{STYLE}</style>;

/** The form, on another feature's page: what starts it is that feature's to say. */
export const routineFormView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const hints = ctx.hints as unknown as RoutineFormHints;
  const here = readOf(ctx, [hints.in]);
  if (!here) return <Skeleton height={360} radius="xl" />;
  const { team, others, starts } = here;
  const was = others.find((r) => r._id === item._id);
  if (item._id && !was) return <Notice tone="neutral">{say("formGone")}</Notice>;
  return (
    <div className="routine-page">
      {style}
      <RoutineForm
        key={item._id ?? ""}
        space={hints.in}
        routine={was?._id}
        was={was ? draftOf(was) : blank(team, { post: "card" })}
        when={picking(localZone(), was?.schedule ?? hints.schedule)}
        fixed
        parts={hints.parts}
        agents={pickable(team)}
        others={others.filter((r) => r._id !== item._id)}
        starts={starts}
        call={ctx.call}
        done={hints.done}
        cancel={hints.cancel}
      />
    </div>
  );
};

/** The command palette's dialog: a new routine where the person is. */
export const newRoutineView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    {style}
    <NewRoutine
      space={item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "")}
      ctx={ctx}
      done={(routine) => {
        document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
        go(routinePath(routine));
      }}
    />
  </>
);
