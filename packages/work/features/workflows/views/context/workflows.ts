/**
 * What an agent knows each turn of the workflows seen where it works (the
 * `workflows` context): each one in use, what it's for, and its cards under way or
 * blocked, by the stage their columns stand for: a space's, as that space sees them, so what
 * other spaces do with a workflow they share leaves it as it was. So a goal said long ago, and
 * what's waiting on it, stay in its prompt after the messages that set them
 * leave it. The rest is `read_workflow`'s.
 *
 * As any turn context, it's told again when it says something else than what
 * the agent still has, so it says only what matters when it changes: no counts,
 * and cards in the order they were made, not where they're dragged.
 */
import type { ViewContext } from "pairz";
import type { Thread } from "pairz/features/chat/contract";
import {
  ALL,
  listedFrom,
  nameOf,
  namesIn,
  only,
  placeOf,
  type Seen,
  spacesOn,
  thingAt,
} from "pairz/features/spaces/contract";
import type { Card, Stage, Workflow } from "../../contract.ts";
import { cardNamed, named } from "../../lib/said.ts";
import { gist } from "../../lib/tools.ts";

/** At most this many workflows, and cards among them: of the rest, it says that there are more. */
const LISTED = 24;

const ACTIVE: readonly Stage[] = ["doing", "blocked"];

export default (thread: Thread, ctx: ViewContext): string | undefined => {
  // Where its chat is: a space, or a channel of several, or of them all.
  const at = thread.in as string | Seen | undefined;
  const place = Array.isArray(at) ? placeOf("thread", { _id: thread._id, in: at }) : at;
  if (!place) return undefined;
  const workflows = ctx.db.collection<Workflow>("workflow").find(
    { ...listedFrom(place, ctx), archived: { $exists: false } },
    { sort: { at: -1 } },
  );
  if (workflows.status !== "ready" || !workflows.value.length) return undefined;
  const listed = workflows.value.slice(0, LISTED).map((workflow) => ({
    workflow,
    columns: workflow.columns.filter((c) => ACTIVE.includes(c.stage)),
  }));
  const cards = ctx.db.collection<Card>("card").find({
    ...listedFrom(place, ctx),
    // Each column by its own value, not `$in`: PostgreSQL then finds each through the index.
    $or: listed.flatMap(({ workflow, columns }) =>
      columns.map((c) => ({ workflow: workflow._id, column: c.id }))
    ),
  }, {
    sort: { at: 1, _id: 1 },
    projection: { workflow: 1, column: 1, title: 1, assignee: 1 },
  });
  if (cards.status !== "ready") return undefined;
  const names = namesIn(ctx, cards.value.flatMap((c) => c.assignee ?? []));
  // Who else sees one, by the names of the spaces its person reaches: who they are changes little.
  const others = listed.flatMap(({ workflow }) => only(workflow.in) ? [] : spacesOn(workflow.in))
    .filter((space) => space !== place);
  const spaces = others.length
    ? ctx.db.collection<{ _id: string; name: string }>("space").find(
      { _id: { $in: [...new Set(others)].sort() } },
      { projection: { name: 1 } },
    )
    : undefined;
  if (spaces && spaces.status !== "ready") return undefined;
  const called = new Map((spaces?.value ?? []).map((space) => [space._id, space.name]));
  const seen = ({ in: list }: Workflow) => {
    if (only(list) === place) return "";
    if (list.includes(ALL)) return " (seen by all spaces)";
    const known = spacesOn(list).flatMap((space) => called.get(space) ?? []);
    return known.length ? ` (seen by ${known.join(", ")} too)` : "";
  };
  const busy = new Set(cards.value.map((c) => c.workflow)).size;
  // Each workflow its share, so one with many doesn't hide another's.
  const each = Math.max(1, Math.floor(LISTED / Math.max(1, busy)));
  return [
    `${
      place !== ALL && !thingAt(place, ctx)
        ? "This space's workflows"
        : "The workflows everyone here sees"
    }, with what ` +
    "each is for and its cards under way or blocked (read_workflow has the rest):",
    ...listed.flatMap(({ workflow, columns }) => {
      const its = columns.flatMap((column) =>
        cards.value.filter((c) => c.workflow === workflow._id && c.column === column.id)
          .map((card) =>
            `  - ${column.name}: ${cardNamed({ ...card, title: gist(card.title, 120) })}` +
            (card.assignee ? `, for ${nameOf(card.assignee, names)}` : "")
          )
      );
      return [
        `- ${named(workflow)}${seen(workflow)}${
          workflow.description ? `: ${gist(workflow.description, 300)}` : ""
        }`,
        ...its.slice(0, each),
        ...(its.length > each ? ["  - and more"] : []),
      ];
    }),
    ...(workflows.value.length > LISTED ? ["- and more workflows (list_workflows)"] : []),
  ].join("\n");
};
