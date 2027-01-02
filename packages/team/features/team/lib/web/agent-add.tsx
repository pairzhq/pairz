/**
 * Adding an agent to a space, or to all of them (kind `agent.add`, item
 * `{ _id }`, the space, or `*`; hints `{ in, mode?, from? }`): the Agents tab of spaces' invite surface
 * (the `spaceInvite` resource), and the command palette's "Add an agent"
 * and "New agent". One the person has met that doesn't work there yet
 * (`KnownAgents`), or a new one made there (`NewAgent`: at once when `mode`
 * is "new", or when there's none to add; `from`, one of the app's agents to
 * start from). For those who manage the space, while it's in use; for all of
 * them, who runs the org; on its page, one they make there is for the spaces they say.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "pairz";
import { Notice, Skeleton } from "pairz/web";
import type { Agent } from "pairz/features/chat/contract";
import { KnownAgents } from "./agent-known.tsx";
import { NewAgent } from "./agent-new.tsx";
import type { Options } from "./agents.ts";
import { mayPlace } from "../for-person.ts";
import { around, everywhere, manages, type Place, placeName, theirsIn, worksIn } from "./places.ts";
import { makesAt, ORG } from "pairz/features/spaces/contract";
import STYLE from "./style.css.ts";
import { type KindOption, kindsOf } from "./agent-describe.tsx";

import { say } from "./words.ts";

export const agentAddView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const its = around(ctx);
  const known = ctx.db.collection("agent").query<Record<string, Agent>>("known", {}).value;
  const options = ctx.db.collection("agent").query<Options>("options", {}).value;
  const work = kindsOf(ctx);
  const style = <style href="team-web" precedence="pairz">{STYLE}</style>;
  if (!its || !known || !options || !work) {
    return (
      <div className="agent-add" aria-busy="true">
        {style}
        <Skeleton height={56} radius="lg" />
        <Skeleton height={56} radius="lg" />
      </div>
    );
  }
  const space = id === ORG ? everywhere(its) : its.places.find((p) => p._id === id);
  // On the org's page, a new one may be for some spaces: who manages one makes it there.
  const makes = id === ORG ? makesAt(its, id, "manage") : manages(space);
  if (!space || !makes || space.archived) {
    return (
      <Notice tone="neutral" icon="lock">
        {!space
          ? say("notYourSpace")
          : space.archived
          ? say("archivedSpace", { place: placeName(space) })
          : say("managersAdd", { place: placeName(space) })}
      </Notice>
    );
  }
  // Those they may have work here, and don't yet: the app's first, then by name. One from outside
  // works in spaces it's given, never in all.
  const others = !manages(space) ? [] : Object.entries(known)
    .filter(([, agent]) =>
      !worksIn(agent, space) && mayPlace(theirsIn(its), agent, id) &&
      !(agent.outside && (id === ORG || space.kind === "personal"))
    )
    .sort(([a, x], [b, y]) =>
      Number(!x.from) - Number(!y.from) ||
      (x.name || a).localeCompare(y.name || b, undefined, { sensitivity: "base" })
    );
  const from = typeof ctx.hints.from === "string" ? ctx.hints.from : undefined;
  return (
    <>
      {style}
      <AddAgent
        space={space}
        known={known}
        others={others}
        options={options}
        first={ctx.hints.mode === "new" || from || !others.length ? "new" : "known"}
        from={from}
        kinds={work.kinds}
        ctx={ctx}
      />
    </>
  );
};

function AddAgent(
  { space, known, others, options, first, from, kinds, ctx }: {
    space: Place;
    known: Record<string, Agent>;
    others: [string, Agent][];
    options: Options;
    first: "known" | "new";
    from?: string;
    kinds?: KindOption[];
    ctx: ViewContext<ReactNode>;
  },
): ReactNode {
  const [mode, setMode] = useState(first);
  return (
    <div className="agent-add">
      {mode === "known"
        ? (
          <KnownAgents
            space={space}
            agents={others}
            ctx={ctx}
            onNew={() => setMode("new")}
          />
        )
        : (
          <NewAgent
            space={space}
            known={known}
            options={options}
            ctx={ctx}
            from={from}
            kinds={kinds}
            onBack={others.length ? () => setMode("known") : undefined}
          />
        )}
    </div>
  );
}
