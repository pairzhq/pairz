/**
 * What workflows offer in the command palette (kind `workflows.palette`, the web
 * shell's `palette` resource), for where the person is and what's typed:
 *
 * - **This workflow**, on a workflow's page: a new card in it (its title typed,
 *   then the column it goes in), its space's workflows, deleting it;
 * - **This space:** its Workflows tab;
 * - **Workflows**, while searching: every workflow the person reaches, to go to;
 * - **Create:** a new workflow where they are, if they may write there (its
 *   name typed).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import { go, type PaletteGroup, type PaletteItem, type PaletteStep } from "pairz/web";
import { ALL, only } from "pairz/features/spaces/contract";
import { mayMake } from "pairz/features/spaces/web";
import type { Workflow } from "../../contract.ts";
import { workflowPath, workflowsTab } from "../../contract.ts";
import { Glyph } from "./glyphs.tsx";
import { placeName, placeOn, placesOf, rightsOn, rightsTo, writes } from "./load.ts";
import { startsAs, type Whose, whoseOn } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const mark = <Glyph name="board" size={18} />;

/** Whose a new card is, where several spaces' show: chosen first. */
const whoseStep = (workflow: Workflow, whose: Whose, call: Call): PaletteStep => ({
  title: `New card in ${workflow.name}: ${say("whoseNone")}`,
  placeholder: say("findSpace"),
  items: () => [{
    title: "",
    items: [
      ...whose.spaces.map((space) => ({
        key: `workflow:new-card:for:${space._id}`,
        label: space.name,
        icon: "users" as const,
        step: newCardStep(workflow, [space._id], call),
      })),
      ...(whose.all
        ? [{
          key: "workflow:new-card:for:all",
          label: say("whoseAll"),
          icon: "building" as const,
          step: newCardStep(workflow, workflow.in, call),
        }]
        : []),
    ],
  }],
});

/** A new card in a workflow: its title typed, then the column it goes in. */
const newCardStep = (workflow: Workflow, own: string[], call: Call): PaletteStep => ({
  title: `New card in ${workflow.name}`,
  placeholder: "What's the outcome?",
  filter: false,
  items: (typed) => {
    const title = typed.trim();
    if (!title) {
      return [{
        title: "",
        items: [{
          key: "workflow:new-card:hint",
          label: "Type the card's title, then choose its column",
          icon: "compose",
          disabled: true,
        }],
      }];
    }
    return [{
      title: "Add it to",
      items: workflow.columns.map((c) => ({
        key: `workflow:new-card:${c.id}`,
        label: `“${title.length > 48 ? `${title.slice(0, 47)}…` : title}” in ${c.name}`,
        icon: "plus" as const,
        run: () =>
          call("card.create", {
            workflow: workflow._id,
            in: own,
            title: title.slice(0, 300),
            column: c.id,
          }),
      })),
    }];
  },
});

/** A new workflow in a space: its name typed. */
const newWorkflowStep = (space: string, where: string, call: Call): PaletteStep => ({
  title: `New workflow in ${where}`,
  placeholder: "Its name",
  filter: false,
  items: (typed) => {
    const name = typed.trim();
    return [{
      title: "",
      items: [
        name
          ? {
            key: "workflow:create",
            label: `Make the workflow “${name.slice(0, 80)}”`,
            leading: mark,
            run: async () => {
              const { workflow } = await call<{ workflow: string }>("workflow.create", {
                in: space,
                name: name.slice(0, 80),
              });
              go(workflowPath(workflow, space));
            },
          }
          : {
            key: "workflow:create:hint",
            label: "Type the workflow's name",
            icon: "compose",
            disabled: true,
          },
      ],
    }];
  },
});

/** Deleting a workflow, once they've read that its cards go too. */
const deleteStep = (workflow: Workflow, place: string, call: Call): PaletteStep => ({
  title: `Delete ${workflow.name}?`,
  confirm: true,
  note: "Its cards go with it, for everyone who sees it. It can't be brought back.",
  items: () => [{
    title: "",
    items: [
      {
        key: "workflow:delete",
        label: `Delete ${workflow.name}`,
        icon: "trash",
        tone: "destructive",
        run: async () => {
          await call("workflow.delete", { workflow: workflow._id });
          go(workflowsTab(place));
        },
      },
      { key: "workflow:keep", label: "Keep it", icon: "close", run: (p) => p.back() },
    ],
  }],
});

export const workflowsPaletteView = (
  _: unknown,
  ctx: ViewContext<ReactNode>,
): PaletteGroup[] | null => {
  const searching = !!String(ctx.hints.search ?? "").trim();
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const page = (ctx.hints.page ?? {}) as { kind?: string; id?: string };
  const places = placesOf(ctx);
  const open = page.kind === "workflow" && page.id
    ? ctx.db.collection<Workflow>("workflow").findOne({ _id: page.id }).value
    : null;
  // Every workflow the person reaches, only while searching.
  const all = searching ? ctx.db.collection<Workflow>("workflow").find({}).value : [];
  const rights = open ? rightsTo(ctx, [open.in]) : {};
  if (!places || open === undefined || !all || !rights) return null;
  const groups: PaletteGroup[] = [];
  const space = open ? placeOn(open, here) : here;
  const place = places.find((p) => p._id === space);
  const can = writes(place);
  if (open) {
    const items: PaletteItem[] = [];
    const whose = whoseOn(open, places, rights);
    const own = startsAs(space!, whose);
    if (own ? space === ALL || can : whose.spaces.length || whose.all) {
      items.push({
        key: "workflow:new-card",
        label: "New card in this workflow…",
        icon: "plus",
        keywords: ["card", "task", "add", open.name],
        step: own ? newCardStep(open, own, ctx.call) : whoseStep(open, whose, ctx.call),
      });
    }
    items.push({
      key: "workflow:space",
      label: `${space === ALL ? "The org" : placeName(place)}'s workflows`,
      leading: mark,
      href: workflowsTab(space!),
    });
    if (rightsOn(rights, open.in).whole) {
      items.push({
        key: "workflow:delete-step",
        label: `Delete ${open.name}…`,
        icon: "trash",
        tone: "destructive",
        step: deleteStep(open, space!, ctx.call),
      });
    }
    // What's open comes first: before the space it's in.
    groups.push({ title: "This workflow", order: 8, items });
  } else if (here && place) {
    groups.push({
      title: "This space",
      order: 10,
      items: [{
        key: "workflow:tab",
        label: say("tab"),
        leading: mark,
        description: "Where the work stands",
        keywords: ["workflow", "workflows", "board", "kanban", "cards", "tasks"],
        href: workflowsTab(here),
      }],
    });
  }
  if (searching && all.length) {
    groups.push({
      title: "Workflows",
      order: 32,
      limit: 6,
      items: all.filter((w) => !w.archived).map((w) => ({
        key: `workflow:${w._id}`,
        label: w.name,
        leading: mark,
        description: only(w.in)
          ? placeName(places.find((p) => p._id === only(w.in)))
          : w.in.includes(ALL)
          ? "All spaces"
          : places.filter((p) => w.in.includes(p._id)).map((p) => placeName(p)).join(", "),
        keywords: [w.description ?? "", "workflow", "board"],
        href: workflowPath(w._id, placeOn(w, here)),
      })),
    });
  }
  const inOrg = space === ALL && mayMake(ctx, "workflow");
  if (inOrg || (space && place && can)) {
    groups.push({
      title: "Create",
      order: 40,
      items: [{
        key: "workflow:new",
        label: "New workflow…",
        leading: mark,
        keywords: ["workflow", "board", "kanban", "project"],
        // In the org, who sees it is said as it's made, on its page.
        ...(inOrg ? { href: `${workflowsTab(ALL)}&new=1` } : {
          description: placeName(place),
          step: newWorkflowStep(space!, placeName(place), ctx.call),
        }),
      }],
    });
  }
  return groups;
};
