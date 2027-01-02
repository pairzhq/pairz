/**
 * What one of the person's computers does for them, in their Personal space:
 * the plans it runs, or that it's shared with others' agents (so none), the
 * other spaces it's in, and, for one the app keeps, its month (the
 * `computer.cost` View).
 */
import type { ReactNode } from "react";
import { LazyView, sayText } from "../../../../hosts/web/mod.ts";
import { isShared, listed, type Machine, type PlanShown, seenOf } from "./plan-states.ts";
import { say } from "./words.ts";

export function Runs(
  { machine: m, plans, here }: {
    machine: Machine;
    plans: PlanShown[];
    /** It's in their Personal space: any other is one more. */
    here?: boolean;
  },
): ReactNode {
  // By the names Your plans give them.
  const runs = plans.filter((p) =>
    p.ways.some((w) => w.engine && seenOf(m.computer, w.engine)?.signedIn)
  ).map((p) => sayText(p.plan));
  const spaces = (m.spaces ?? []).filter((s) => s.kind !== "personal").map((s) => s.name);
  return (
    <span className="desk-runs">
      <span>
        {isShared(m)
          ? say("failShared", { computer: m.name })
          : runs.length
          ? say("yoursServes", { plans: listed(runs) })
          : say("yoursServesNone")}
      </span>
      {spaces.length
        ? <span>{say(here ? "yoursAlsoIn" : "yoursIn", { spaces: listed(spaces) })}</span>
        : null}
      {m.kind
        ? (
          <LazyView
            kind="computer.cost"
            item={{ computer: m.computer._id }}
            hints={{ mode: "month" }}
            fallback={null}
          />
        )
        : null}
    </span>
  );
}
