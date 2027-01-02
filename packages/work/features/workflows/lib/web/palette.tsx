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
import { confirmStep, go, type PaletteGroup, type PaletteItem, type PaletteStep } from "pairz/web";
import { ALL, aroundOf, makesAt, mayIn, only } from "pairz/features/spaces/contract";
import { placeName } from "pairz/features/spaces/web";
import type { Workflow } from "../../contract.ts";
import { workflowPath, workflowsTab } from "../../contract.ts";
import { Glyph } from "./glyphs.tsx";
import { placeOn, placeSaid, rightsOn, rightsTo } from "./load.ts";
import { startsAs, type Whose, whoseOn } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const mark = <Glyph name="board" size={18} />;

/** Whose a new card is, where several spaces' show: chosen first. */
const whoseStep = (workflow: Workflow, whose: Whose, call: Call): PaletteStep => ({
  title: `${say("newCardIn", { workflow: workflow.name })}: ${say("whoseNone")}`,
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
  title: say("newCardIn", { workflow: workflow.name }),
  placeholder: say("outcome"),
  filter: false,
  items: (typed) => {
    const title = typed.trim();
    if (!title) {
      return [{
        title: "",
        items: [{
          key: "workflow:new-card:hint",
          label: say("typeTitle"),
          icon: "compose",
          disabled: true,
        }],
      }];
    }
    return [{
      title: say("addTo"),
      items: workflow.columns.map((c) => ({
        key: `workflow:new-card:${c.id}`,
        label: say("titleIn", {
          title: title.length > 48 ? `${title.slice(0, 47)}…` : title,
          column: c.name,
        }),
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
  title: say("newWorkflowIn", { space: where }),
  placeholder: say("fieldName"),
  filter: false,
  items: (typed) => {
    const name = typed.trim();
    return [{
      title: "",
      items: [
        name
          ? {
            key: "workflow:create",
            label: say("makeNamed", { name: name.slice(0, 80) }),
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
            label: say("typeName"),
            icon: "compose",
            disabled: true,
          },
      ],
    }];
  },
});

/** Deleting a workflow, once they've read that its cards go too. */
const deleteStep = (workflow: Workflow, place: string, call: Call) =>
  confirmStep({
    key: "workflow:delete",
    title: say("deleteAsk", { name: workflow.name }),
    note: say("deleteAbout"),
    yes: {
      label: say("deleteNamed", { name: workflow.name }),
      icon: "trash",
      tone: "destructive",
      run: async () => {
        await call("workflow.delete", { workflow: workflow._id });
        go(workflowsTab(place));
      },
    },
  });

export const workflowsPaletteView = (
  _: unknown,
  ctx: ViewContext<ReactNode>,
): PaletteGroup[] | null => {
  const searching = !!String(ctx.hints.search ?? "").trim();
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const page = (ctx.hints.page ?? {}) as { kind?: string; id?: string };
  const around = aroundOf(ctx);
  const open = page.kind === "workflow" && page.id
    ? ctx.db.collection<Workflow>("workflow").findOne({ _id: page.id }).value
    : null;
  // Every workflow the person reaches, only while searching.
  const all = searching ? ctx.db.collection<Workflow>("workflow").find({}).value : [];
  const rights = open ? rightsTo(ctx, [open.in]) : {};
  if (!around || open === undefined || !all || !rights) return null;
  const { places } = around;
  const groups: PaletteGroup[] = [];
  const space = open ? placeOn(open, here) : here;
  const place = places.find((p) => p._id === space);
  const can = mayIn(place, "write");
  if (open) {
    const items: PaletteItem[] = [];
    const whose = whoseOn(open, places, rights);
    const own = startsAs(space!, whose);
    if (own ? space === ALL || can : whose.spaces.length || whose.all) {
      items.push({
        key: "workflow:new-card",
        label: say("newCardHere"),
        icon: "plus",
        keywords: ["card", "task", "add", open.name],
        step: own ? newCardStep(open, own, ctx.call) : whoseStep(open, whose, ctx.call),
      });
    }
    items.push({
      key: "workflow:space",
      label: space === ALL
        ? say("orgWorkflows")
        : say("spaceWorkflows", { space: placeSaid(place) }),
      leading: mark,
      href: workflowsTab(space!),
    });
    if (rightsOn(rights, open.in).whole) {
      items.push({
        key: "workflow:delete-step",
        label: say("deleteMenu", { name: open.name }),
        icon: "trash",
        tone: "destructive",
        step: deleteStep(open, space!, ctx.call),
      });
    }
    // What's open comes first: before the space it's in.
    groups.push({ title: say("thisWorkflow"), order: 8, items });
  } else if (here && place) {
    groups.push({
      title: say("thisSpaceTitle"),
      order: 10,
      items: [{
        key: "workflow:tab",
        label: say("tab"),
        leading: mark,
        description: say("tabAbout"),
        keywords: ["workflow", "workflows", "board", "kanban", "cards", "tasks"],
        href: workflowsTab(here),
      }],
    });
  }
  if (searching && all.length) {
    groups.push({
      title: say("tab"),
      order: 32,
      limit: 6,
      items: all.filter((w) => !w.archived).map((w) => ({
        key: `workflow:${w._id}`,
        label: w.name,
        leading: mark,
        description: only(w.in)
          ? placeSaid(places.find((p) => p._id === only(w.in)))
          : w.in.includes(ALL)
          ? say("allSpaces")
          : places.filter((p) => w.in.includes(p._id)).map((p) => placeName(p)).join(", "),
        keywords: [w.description ?? "", "workflow", "board"],
        href: workflowPath(w._id, placeOn(w, here)),
      })),
    });
  }
  if (space && makesAt(around, space)) {
    groups.push({
      title: say("create"),
      order: 40,
      items: [{
        key: "workflow:new",
        label: say("newWorkflowMenu"),
        leading: mark,
        keywords: ["workflow", "board", "kanban", "project"],
        // In the org, who sees it is said as it's made, on its page.
        ...(space === ALL ? { href: `${workflowsTab(ALL)}&new=1` } : {
          description: placeSaid(place),
          step: newWorkflowStep(space, placeSaid(place), ctx.call),
        }),
      }],
    });
  }
  return groups;
};
