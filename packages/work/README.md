# @pairz/work

Kanban boards and shared Markdown documents, in a space, for people and agents: two features for
[Pairz](https://github.com/pairzhq/pairz), beside its `chat` and `spaces`.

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
import { boards, documents } from "@pairz/work";

const runtime = await createRuntime({
  store,
  features: [models, chat, spaces, identity, contacts, boards, documents, app],
});
```

```ts
// In the browser, beside the web shell's front ends:
import { boardsWeb, documentsWeb } from "@pairz/work/web";

await web({ features: [webShell, chatWeb, spacesWeb, boardsWeb, documentsWeb], root });
```

| Import                 | What it has                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------- |
| `@pairz/work`          | `boards` (kanban), `documents` (shared Markdown with versions and merges)             |
| `@pairz/work/web`      | `boardsWeb`, `documentsWeb`: a space's Board and Documents tabs, their pages          |
| `@pairz/work/contract` | their shapes (`Board`, `Card`, `Document`…) and addresses, for features built on them |

Both live in spaces (read where the space is read, changed where it's written), change only through
their Actions, and give agents tools wherever a conversation is in a space.

- **Boards** are kanban: columns in order (a new one starts with Backlog, To do, Doing, Blocked, In
  review and Done), cards dragged within and across them, owners, labels and due dates, and fields
  of the board's own. Its collections are `board` and `card`; its tools, `list_boards`,
  `read_board`, `create_board`, `update_board`, `create_card`, `update_card` and `move_card`. The
  app words the one line about agents on an empty Board tab (`boardsText: { agentHint: "…" }`, a
  resource).
- **Documents** are Markdown where every save is a version (who, what, when), a save that started
  from an old version is merged line by line or refused as a `conflict` for the person to settle, an
  old version comes back as a new one, and who has one open is live. Its collections are `document`,
  `documentVersion` and `documentPresence`; its tools, `list_documents`, `read_document`,
  `write_document`, `append_document` and `edit_document`.

## A board's own fields

A board can say what each of its cards holds besides a title, an owner, labels and a due date:

```ts
const { board } = await ctx.call("board.create", {
  in: space,
  name: "Reviews",
  columns: ["To do", "Reading", "Done"],
  fields: [
    { name: "Site", type: "link", required: true },
    { name: "Pages", type: "number" },
    { name: "Size", type: "choice", options: ["Small", "Large"] },
  ],
});
await ctx.call("card.create", { board, title: "The shop", fields: { pages: 12, size: "small" } });
```

- **Types:** `text`, `number`, `date` (`YYYY-MM-DD`), `choice` (its option's id), `checkbox` (true
  or false) and `link` (http or https). A value that doesn't fit is refused, naming the field.
- **Ids** are made from the names, as columns' are (`Page count` is `page-count`), and kept when a
  field or an option is renamed. `board.create` answers with them. Actions take values by id;
  agents' tools, by name.
- **`required`** is checked when a card leaves the first column, whoever moves it, and when one is
  made past it. A checkbox is filled in once it's ticked.
- **Changing them** is `board.update`'s `fields`: the whole list in its new order, as `columns` is.
  One left out is taken off: it stays in `board.fields` as `removed`, cards keep their values, and
  adding it back by its name shows them. A new type is refused while cards hold values that don't
  fit it, saying how many. An option taken off stays on the cards that have it.
- **The record:** a card's events hold the card (`doc.board`, `doc.column`, `doc.fields.pages`) and
  what changed (`changed: ["fields", …]`, not which field), so a Processor's `where` can filter on
  them.

A feature that depends on a board's column or field says so in a `boardUses` resource. Taking one
off is then refused (`in_use`, naming what uses it) until it's called with `confirm: true`; the web
asks the person, and an agent's tool asks whom it works for:

```ts
resources: {
  boardUses: {
    digests: {
      find: async (board, ctx) =>
        (await ctx.as().db.collection("digest").find({ board: board._id }))
          .map((d) => ({ name: `the digest “${d.name}”`, field: d.field })),
    },
  },
}
```

On the web, `boardColumnItems` adds an entry to every column's menu, which opens a View in a sheet
(item `{ board, column }`):
`{ digest: { title: "Send a digest", view: "digest.column", order: 10 } }`.

Through 1.0.0-rc.32 these were `pairz/plugins/work` and `pairz/plugins/work/web`. Their names
(collections, Actions, events, Views, resources) are the same, so an app's data stays as it is: only
its imports change. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md).

## How it's made

Each feature is laid out as an app's are, a file per declaration in `features/boards/` and
`features/documents/` (`collections/`, `actions/`, `resources/`, `views/web/`, `resources/web/`,
`feature.ts`, `lib/`), and `pairz gen --package` writes its entry points into its folder
(`features/boards/mod.ts` and `web.ts`), which the package's own entries re-export. After changing a
declaration, run `deno run -A ../../cli/mod.ts gen --package` in this folder and commit what it
writes; `--check` fails while an entry point is stale.
