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
  review and Done), cards dragged within and across them, owners, labels and due dates. Its
  collections are `board` and `card`; its tools, `list_boards`, `read_board`, `create_board`,
  `create_card`, `update_card` and `move_card`. The app words the one line about agents on an empty
  Board tab (`boardsText: { agentHint: "…" }`, a resource).
- **Documents** are Markdown where every save is a version (who, what, when), a save that started
  from an old version is merged line by line or refused as a `conflict` for the person to settle, an
  old version comes back as a new one, and who has one open is live. Its collections are `document`,
  `documentVersion` and `documentPresence`; its tools, `list_documents`, `read_document`,
  `write_document`, `append_document` and `edit_document`.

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
