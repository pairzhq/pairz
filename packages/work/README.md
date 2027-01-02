# @pairz/work

Workflows, each shown as a board, columns that start work and shared Markdown documents, in a space,
for people and agents: features for [Pairz](https://github.com/pairzhq/pairz), beside its `chat` and
`spaces`.

```sh
npm install @pairz/work pairz          # Node 24+, Bun
deno add jsr:@pairz/work jsr:@pairz/pairz
```

It goes with Pairz at the same version (they're released together): `@pairz/work@x.y.z` with
`pairz@x.y.z`.

```ts
import { createRuntime } from "pairz";
import { models } from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { routines } from "pairz/features/routines";
import { columnActions, documents, workflows } from "@pairz/work";

const runtime = await createRuntime({
  store,
  features: [
    models,
    chat,
    spaces,
    identity,
    contacts,
    routines,
    workflows,
    columnActions,
    documents,
    app,
  ],
});
```

```ts
// In the browser, beside the web shell's front ends:
import { columnActionsWeb, documentsWeb, workflowsWeb } from "@pairz/work/web";

await web({
  features: [
    webShell,
    chatWeb,
    spacesWeb,
    routinesWeb,
    workflowsWeb,
    columnActionsWeb,
    documentsWeb,
  ],
  root,
});
```

| Import                 | What it has                                                                                                                            |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `@pairz/work`          | `workflows` (kanban), `columnActions` (a card entering a column starts work), `documents` (shared Markdown with versions and merges)   |
| `@pairz/work/web`      | `workflowsWeb`, `columnActionsWeb`, `documentsWeb`: a space's Workflows and Documents tabs (the org's too), and their pages            |
| `@pairz/work/contract` | their shapes (`Workflow`, `Card`, `Document`…) and addresses, and when a card enters a column (`entering`), for features built on them |

Each works without the others, except that `columnActions` needs `workflows` and Pairz's `routines`.
Workflows and documents say who sees them, one space, several or all (the spaces feature's list,
changed with `seen.set`), change only through their Actions, and give agents tools wherever a
conversation is in a space.

- **Workflows** are columns that cards go through (a new one starts with Backlog, To do, Doing,
  Blocked, In review and Done), with owners, labels and due dates, and fields of the workflow's own.
  The workflow is what's saved; its board is how people look at its cards, and drag them. Its
  collections are `workflow` and `card`; its tools, `list_workflows`, `read_workflow`,
  `create_workflow`, `update_workflow`, `create_card`, `update_card` and `move_card`. The app words
  the one line about agents on an empty Workflows tab (`workflowsText: { agentHint: "…" }`, a
  resource).
  - **A column's name is the workflow's own; its stage is one of six** (`STAGES`: `backlog`, `todo`,
    `doing`, `blocked`, `review`, `done`), so code and agents know what "Lab work" stands for. Say
    it (`columns: [{ name: "Lab work", stage: "doing" }]`), or a new column takes the one its name
    suggests. Renaming a column keeps its stage; the workflow's Setup changes it.
  - **A column whose stage is `done` has its latest on top,** as a card goes there unless someone
    puts it elsewhere; in the others it goes to the bottom. It only grows, so it shows its first 50
    cards: "Show older" shows 50 more, and the filters go through every card. Agents'
    `read_workflow` does the same: `latest` says how many.
  - **Agents know their space's workflows each turn** (the `workflows` context): each one's name and
    description, and its cards in `doing` or `blocked`. So write a workflow's goal in its
    description. Turn it off with `context: { workflows: null }`, a resource.
  - **Setup** is where a workflow is set up, on its page: its columns, each with its stage and what
    it starts, its fields, who sees it, who sees every card, and deleting it. `update_workflow` does
    the same for agents.
- **Documents** are Markdown where every save is a version (who, what, when), a save that started
  from an old version is merged line by line or refused as a `conflict` for the person to settle, an
  old version comes back as a new one, and who has one open is live. One several spaces see is one
  document: anyone who writes in one of them works on it, and who writes in all of them deletes it
  and says who sees it (on its page, or `seen.set`), its history with it. The Documents tab shows
  the latest 50, older ones as asked, and a search through all. Its collections are `document`,
  `documentVersion` and `documentPresence`; its tools, `list_documents`, `read_document`,
  `write_document`, `append_document` and `edit_document`.

## A workflow several spaces see

A workflow that several spaces see (`seen.set` with `on: "workflow"`) is one process, with each
space's own cards:

```ts
await ctx.call("seen.set", { on: "workflow", id: workflow, in: ["design", "sales", "leads"] });
await ctx.call("card.create", { workflow, title: "The shop", in: ["design"] });
await ctx.call("workflow.update", { workflow, watch: ["leads"] });
```

- **Each card says whose it is** (`own`: a space, several, or all of them), and a space sees its
  own. Where more than one could be meant, `card.create` asks for `in`; `seen.set` with `on: "card"`
  changes it. An owner who's in none of its spaces any more is taken off it, and the answer says who
  (`left`).
- **Who sees every card** (`watch`) is the workflow's: those spaces see every card, and work on
  them, but a card stays its own spaces'. It's in each card's list (`in`), so changing it rewrites
  them, a page at a time: `watching` counts them until it's done. Taking it back leaves each card as
  it was.
- **Setting it up takes who may write in every space on its list**, since it's the same for all: its
  columns, fields and name, who sees it and every card, deleting it.
- **A space that comes off the list** no longer sees the workflow, nor its cards there. They stay
  whose they are (`own`), and show again once it's back: who sees them (`in`) is said again, a page
  at a time, each time the list changes.
- **A column has one order** for every space that sees it.
- **What a column starts** goes once for a card, in the first space it's for, never in one that only
  watches. Its routines are for the spaces that see the workflow, and follow its list.

The page is the same for all: `/workflow/<id>?in=<space>` is a space's own, and without `in`, all
that its reader sees, each card saying whose it is.

## Cards that point to others

A field of type `card` holds other cards, of any workflow or only one (`workflow`), one or several
(`many`): `{ name: "Epic", type: "card" }`. Actions take ids
(`fields: { epic: "c1", needs: ["c2", "c3"] }`, the whole list); agents' tools, titles too.

- **Each link is a document of its own** (`cardLink`), which goes with the card that points. The
  query `card.links` says what a card points to, and what points to it; `card.pointing`, what
  several do; `card.find`, those to choose from.
- **Someone who can't see the other card** reads that there's one, and nothing of it: on the web, in
  tools, in a refusal. Links aren't in a card's events either.
- **`required`** is filled in once it points to a card.

## A workflow's own fields

A workflow can say what each of its cards holds besides a title, an owner, labels and a due date:

```ts
const { workflow } = await ctx.call("workflow.create", {
  in: space,
  name: "Reviews",
  columns: [{ name: "To do" }, { name: "Reading", stage: "doing" }, { name: "Done" }],
  fields: [
    { name: "Site", type: "link", required: true },
    { name: "Pages", type: "number" },
    { name: "Size", type: "choice", options: ["Small", "Large"] },
  ],
});
await ctx.call("card.create", {
  workflow,
  title: "The shop",
  fields: { pages: 12, size: "small" },
});
```

- **Types:** `text`, `number`, `date` (`YYYY-MM-DD`), `choice` (its option's id), `checkbox` (true
  or false), `link` (http or https) and `card` (above). A value that doesn't fit is refused, naming
  the field.
- **Ids** are made from the names, as columns' are (`Page count` is `page-count`), and kept when a
  field or an option is renamed. `workflow.create` answers with them. Actions take values by id;
  agents' tools, by name.
- **`required`** is checked when a card leaves the first column, whoever moves it, and when one is
  made past it. A checkbox is filled in once it's ticked.
- **Changing them** is `workflow.update`'s `fields`: the whole list in its new order, as `columns`
  is. One left out is taken off: it stays in `workflow.fields` as `removed`, cards keep their
  values, and adding it back by its name shows them. A new type is refused while cards hold values
  that don't fit it, saying how many. An option taken off stays on the cards that have it.
- **The record:** a card's events hold the card (`doc.workflow`, `doc.column`, `doc.fields.pages`)
  and what changed (`changed: ["fields", …]`, not which field), so a Processor's `where` can filter
  on them.

A feature that depends on a workflow's column or field says so in a `workflowUses` resource. Taking
one off is then refused (`in_use`, naming what uses it) until it's called with `confirm: true`; the
web asks the person, and an agent's tool asks whom it works for:

```ts
resources: {
  workflowUses: {
    digests: {
      find: async (workflow, ctx) =>
        (await ctx.as().db.collection("digest").find({ workflow: workflow._id }))
          .map((d) => ({ name: `the digest “${d.name}”`, field: d.field })),
    },
  },
}
```

An entry with `starts: true` is one that a card entering its `column` sets off: `read_workflow` says
so to agents.

On the web, `workflowColumnItems` adds a View under every column in the workflow's Setup (item
`{ workflow, column }`): `{ digest: { title: "Send a digest", view: "digest.column", order: 10 } }`.
With `marks`, the columns that have something of it show its icon on the board, which leads there:
`marks: (workflow, ctx, place) => ({ [column]: "2 digests" })`.

## When a card enters a column

With `columnActions`, a column does something when a card is made in it or moved into it: sends a
message to an agent, calls a tool, or runs another routine. Those who set the workflow up set it in
its Setup, under each column, "When a card enters", and may add several. Each is a
[routine](https://github.com/pairzhq/pairz/blob/main/docs/guides/agents.md) for the spaces that see
the workflow (`in: "workflow:<id>"`, or one space), so code makes one with the same Action:

```ts
import { entering } from "@pairz/work/contract";

await ctx.call("routine.create", {
  in: space,
  name: "Read it",
  schedule: entering(workflow, "reading"),
  text: "Read {card.fields.site} and say what's unclear.",
  agent: "reader",
  post: "card",
});
```

- **What starts it:** the card, whoever moves it, once each time it enters. Moving it within the
  column or changing it there starts nothing, and nor does the routine's own work moving it back.
  Fifty cards moved at once start fifty runs. Taking off a column sends its cards into another one,
  which starts that one's actions. The runs of one routine stop at 200 an hour, routines' limit.
- **Who it runs as:** whoever set it up, only in the card's space. It reads nothing of their
  Personal space, and uses none of the apps they signed in to for themselves, since anyone who can
  move a card starts it. It uses the integrations shared with the space.
- **What it fills in:** `{card.title}`, and a field by its id, `{card.fields.site}`. A choice is its
  option's id.
- **Its column gone:** taking off a column or a field that a routine uses asks first (`in_use`).
  Taken off anyway, or with its workflow archived or deleted, the routine pauses and says why. It
  turns on again once the column is back, by the same name, or once it starts at another. A field
  taken off stays on the cards, so its routine goes on.
- **Agents** set one up as any routine an event starts (`schedule_routine`), once their person says
  yes. `read_workflow` tells them which columns start work.

Through 1.0.0-rc.32 these were `pairz/plugins/work` and `pairz/plugins/work/web`. Their names
(collections, Actions, events, Views, resources) are the same, so an app's data stays as it is: only
its imports change. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md).

## How it's made

Each feature is laid out as an app's are, a file per declaration in `features/workflows/`,
`features/column-actions/` and `features/documents/` (`collections/`, `actions/`, `resources/`,
`views/web/`, `resources/web/`, `feature.ts`, `lib/`), and `pairz gen --package` writes its entry
points into its folder (`features/workflows/mod.ts` and `web.ts`), which the package's own entries
re-export. After changing a declaration, run `deno run -A ../../cli/mod.ts gen --package` in this
folder and commit what it writes; `--check` fails while an entry point is stale.
