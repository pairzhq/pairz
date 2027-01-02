/**
 * A new routine in a space, or for all of them (`"*"`): the form, starting from what's usual (every
 * weekday at nine, where the person is; the default responder
 * there), or from an example. In a dialog of the tab's own, or the command
 * palette's (kind `routine.new`, item `{ _id }`, the space or `"*"`). And the form for
 * another feature's page, which says what starts it (kind `routine.form`,
 * item `{ _id }`, the routine to change, if there's one;
 * `RoutineFormHints`, contract.ts).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { go, Notice, Skeleton } from "../../../../hosts/web/mod.ts";
import type { Team } from "../../../chat/contract.ts";
import type { Listed, Routine, Starts } from "../../collections/routine.ts";
import type { RoutineFormHints } from "../../contract.ts";
import { localZone } from "../schedule.ts";
import { type Pickable, RoutineForm } from "./form.tsx";
import { type Draft, draftOf, type Example, picking, routinePath } from "./routines.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";
import { ALL } from "../../../spaces/contract.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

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

export function NewRoutine(
  { space, team, others, starts, example, call, done }: {
    space: string;
    team: Team;
    others: Pick<Routine, "_id" | "name">[];
    starts: Starts[];
    example?: Example;
    call: Call;
    done(routine: string): void;
  },
): ReactNode {
  return (
    <RoutineForm
      space={space}
      several={space === ALL}
      was={blank(team, { name: example?.name ?? "", text: example?.text ?? "" })}
      when={{ ...picking(localZone()), ...example?.when }}
      agents={pickable(team)}
      others={others}
      starts={starts}
      call={call}
      done={done}
    />
  );
}

/** What the form reads of a space, live; undefined until it's all here. */
function placeOf(ctx: ViewContext<ReactNode>, space: string) {
  const team = ctx.db.collection("thread").query<Team>("agents", { in: space }).value;
  const others = ctx.db.collection("routine").query<Listed[]>("list", { in: space }).value;
  const starts = ctx.db.collection("routine").query<Starts[]>("starts", {}).value;
  return team && others && starts ? { team, others, starts } : undefined;
}

const style = <style href="routines-web" precedence="pairz">{STYLE}</style>;

/** The form, on another feature's page: what starts it is that feature's to say. */
export const routineFormView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const hints = ctx.hints as unknown as RoutineFormHints;
  const here = placeOf(ctx, hints.in);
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
export const newRoutineView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const here = placeOf(ctx, space);
  if (!here) return <Skeleton height={360} radius="xl" />;
  if (!here.team.here.length) {
    return <Notice tone="neutral">No agent answers in this space yet: add one first.</Notice>;
  }
  return (
    <>
      {style}
      <NewRoutine
        space={space}
        {...here}
        call={ctx.call}
        done={(routine) => {
          document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
          go(routinePath(routine));
        }}
      />
    </>
  );
};
