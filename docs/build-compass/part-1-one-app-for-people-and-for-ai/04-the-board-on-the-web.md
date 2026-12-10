---
title: "Chapter 4: The board on the web"
description: "A Board tab on every space's page: a live View that reads the board as the person sees it, a card form whose refusals land under their fields, a Move menu that calls card.move, and a delete that asks first. No CSS: the toolkit's pieces and Compass's theme."
section: Build Compass
order: 40
status: stable
---

# Chapter 4: The board on the web

> Part 1 · Code: `chapter-4` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [a business app's screens](../../guides/a-business-apps-screens.md),
> [the web toolkit](../../guides/the-web-toolkit.md),
> [spaces on the web](../../reference/features/spaces-web.md)

## The pain

A board is something people look at together. Bruno moves a card, and Ana's screen still shows it
where it was until she reloads. So screens fetch, cache and poll, and each one gets its own idea of
when to ask again.

Screens also bring their own way in. A page that saves through an endpoint of its own has checks of
its own, and a stylesheet of its own that drifts from the rest of the app.

## The problem

You want the board's screen to be one more caller. It reads what the person reaches, writes as the
person, and moves a card through the same `card.move` as everyone else. It stays live: when anyone
changes the board (a script, North, another window), it redraws. And it looks like Compass without a
line of CSS.

## The request

```text
Read node_modules/pairz/AGENTS.md ("A business app's web front end", whole),
a-business-apps-screens.md ("The rules every screen keeps", "Files and names", "A form in a
dialog", "A View inside a View"), the-web-toolkit.md ("Theming without CSS", "Laying out a
screen", "Confirming an action", "A record in a dialog") and the spaces-web page (`spaceTabs`).
Show a space's boards on a Board tab: a `panel:board` View, a `dialog:card` RecordDialog, the
columns in a component of `lib/web/`, a Move menu that calls `card.move`, a delete that asks
first. The tab and Compass's theme go in `resources/web/`. Toolkit pieces and the theme only, no
CSS.
```

A **View** is how data shows in one place. A web View is a function the runtime runs as the person
looking, and runs again when what it read changes. Its name says where it shows: `panel:board` is a
panel, `dialog:card` a dialog.

## The solution

Eleven files change: `git diff chapter-3 chapter-4`.

### The Board tab

`features/board/views/web/panel/board.tsx`:

```tsx
import type { Reached } from "pairz/features/spaces/contract";
import type { ViewContext } from "pairz";
import type { ReactNode } from "react";
import type { Board, Card } from "../../../contract.ts";
import { COLUMNS } from "../../../lib/columns.ts";
import { Columns } from "../../../lib/web/Columns.tsx";

/**
 * `panel:board`: a space's boards, column by column; spaces' Board tab shows it (item `{ _id }`,
 * the space; hints `{ in, mode, query }`). The address opens a card's dialog over it:
 * `?tab=board&card=<id>`, or `card=new` with its `board` and `column`. Live: a commit that changes
 * what it read draws it again, whoever made it.
 */
export default function board(item: { _id: string }, ctx: ViewContext<ReactNode>): ReactNode {
  const space = item._id;
  const boards = ctx.db.collection("board").query<(Board & { _id: string })[]>("inSpace", {
    in: space,
  });
  const reached = ctx.db.collection("space").query<Reached[]>("reached", {});
  if (boards.status === "loading" || reached.status === "loading") return null;
  const place = reached.value.find((s) => s._id === space);
  const shown = boards.value.map((b) => ({
    board: b,
    cards: ctx.db.collection("card").query<(Card & { _id: string })[]>("onBoard", { board: b._id })
      .value ?? [],
    done: ctx.db.collection("tally").findOne({ _id: b._id }).value?.done ?? 0,
  }));

  const tab = `/space/${encodeURIComponent(space)}?tab=board`;
  const query = (ctx.hints.query ?? {}) as { card?: string; board?: string; column?: string };
  const cards = ctx.db.collection("card");
  return (
    <Columns
      boards={shown}
      can={!!place?.can.includes("write")}
      // Plain saves: a new board, a card deleted. A move is more, so it's the Action.
      make={() =>
        ctx.db
          .collection("board")
          .insertOne({ in: space, name: place?.name ?? "Board", columns: COLUMNS })}
      move={(card, to) => ctx.call("card.move", { card, ...to })}
      remove={(card) => cards.deleteOne({ _id: card })}
      cardHref={(card) => `${tab}&card=${card}`}
      addHref={(board, column) => `${tab}&card=new&board=${board}&column=${column}`}
      dialog={query.card
        ? ctx.show("dialog:card", {
          _id: query.card,
          board: query.board,
          column: query.column,
          back: tab,
        })
        : null}
    />
  );
}
```

- **It reads in its own body.** The boards and each board's cards come from the named queries of
  chapter 2, and the tally from its collection. Each read runs as the person looking, under the
  rules. There's no `fetch`, no `/api/` and no effect.
- **It knows what the person may do.** Spaces' `space.reached` says what the person can do in each
  space they reach. A viewer gets the boards without the buttons (`can`).
- **It holds no state.** It hands values and three handlers to one component. The handlers are the
  three ways the page changes the board: `make` and `remove` are plain saves, and `move` is
  `card.move`, the Action.
- **The address opens a card.** `?tab=board&card=<id>` shows `dialog:card` over the board, through
  `ctx.show`, in the View's body, so a card has a link of its own and Back closes it.

`features/board/lib/columns.ts` holds a new board's columns, To do, Doing and Done. `done` is the id
the tally counts.

### The columns

`features/board/lib/web/Columns.tsx` draws the boards. It's a component, not a View, because it asks
before a delete with `useConfirm`, a React hook, and a View holds no hooks. Its pieces are all the
toolkit's: a `Grid` of column `Card`s, each card a small `Card` with a link to its dialog and a
`Menu`. A card's menu:

```tsx
const [question, confirm] = useConfirm();
// A refusal (the card was just deleted, the column removed) shows in the Action's words.
const act = (work: () => Promise<unknown>) => () =>
  void work().catch((error) => toast(message(error), "destructive"));

/** A card's menu, for the card at `i` in its column's cards (`here`). */
const menuOf = (board: Shown["board"], here: Shown["cards"], i: number) => {
  const card = here[i];
  const [above, below] = [here[i - 1], here[i + 1]];
  const to = (where: Move) => act(() => move(card._id, where));
  const items: (MenuItem | "separator")[] = [];
  if (above) items.push({ label: "Move up", onSelect: to({ before: above._id }) });
  if (below) items.push({ label: "Move down", onSelect: to({ after: below._id }) });
  for (const other of board.columns.filter((c) => c.id !== card.column)) {
    items.push({
      label: `Move to ${other.name}`,
      icon: "move",
      onSelect: to({ column: other.id }),
    });
  }
  items.push("separator", {
    label: "Delete",
    icon: "trash",
    tone: "destructive",
    onSelect: () =>
      void confirm({
        title: `Delete “${card.title}”?`,
        message: "It goes from the board for everyone. This can't be undone.",
        danger: true,
        toast: "Card deleted.",
        onConfirm: () => remove(card._id),
      }),
  });
  return items;
};
```

- **Every move is `card.move`.** Move up and Move down go `before` or `after` a neighbour; Move to
  goes to another column's bottom. The menu computes no order: the Action does.
- **A refusal shows in the Action's words.** If the card was just deleted in another window, the
  toast says what `card.move` said.
- **Delete asks first,** with the toolkit's confirm dialog: `danger`, and a toast once it's done.
- **No board yet:** an `EmptyState` with "Make a board", for those who may write.

Cards move by menu, not by dragging. The toolkit has no piece for dragging yet, and AGENTS.md keeps
an app's screens to the toolkit, with no CSS of their own. Chapter 20's board, Pairz's own, drags
with CSS of its own.

### The card's dialog

`features/board/views/web/dialog/card.tsx` is a-business-apps-screens.md's form in a dialog:

```tsx
/** What the form says of a field the schema refuses: the schema's own words are for developers. */
const SAYS = { title: "Give the card a title." };
```

```tsx
return (
  <RecordDialog<Card>
    title={card ? card.title : "New card"}
    record={card}
    defaults={defaults}
    errors={SAYS}
    toast="Card saved."
    // Plain saves, as whoever's at the page: under the rules and the schema, on the record.
    onSave={(change) =>
      change.kind === "create"
        ? cards.insertOne(change.values)
        : cards.updateOne({ _id: change._id }, change.update)}
    onClose={close}
  >
    {(form) => (
      <>
        <Field label="Title" required error={form.error("title")}>
          {(control) => <Input {...control} {...form.text("title")} required />}
        </Field>
        <Field label="What it is" error={form.error("description")}>
          {(control) => (
            <Textarea
              {...control}
              {...form.text("description")}
              rows={5}
              placeholder="What done looks like, and what blocks it."
            />
          )}
        </Field>
      </>
    )}
  </RecordDialog>
);
```

- **Saves are plain saves.** A new card is `insertOne`, an edit is `updateOne` with `change.update`,
  which holds only the fields that changed, so it never writes back a field nobody touched.
- **A refusal lands under its field.** When the schema refuses the title, it names `title` (chapter
  2's `detail.field`), and the form shows `SAYS.title` under it, in words for people.
- **A new card goes at the bottom of its column.** Its `defaults` compute the order with the same
  `lib/order.ts` the Action uses.
- **The dialog edits words only.** Moving is the menu's, so there's one way a card moves from the
  page.

### The tab, and the look

The Board tab is a `spaceTabs` entry, a resource the spaces feature reads to place tabs on a space's
page. Only the browser reads it, so it's in the board feature's `resources/web/` folder:
`features/board/resources/web/spaceTabs.ts`.

```ts
/** The board's tab on every space's page (spaces' front end): the space's boards, `panel:board`. */
export default { board: { title: "Board", view: "panel:board", icon: "check-circle", order: 20 } };
```

The compiler sends what's in `views/web/` and `resources/web/` to the browser, in the feature's
`web.ts` (`#pairz/features/board/web.ts`), and leaves it out of the server's `mod.ts`.

Compass's look is `features/compass/resources/web/theme.ts`: production Compass's colours for light
and dark, and its mark as the logo, as plain data, the `theme` resource. So the compass feature has
a web front end too, `compassWeb`, and `front.ts` lists features and nothing else:

```ts
/**
 * Compass's front ends, for the browser: Pairz's web shell, chats and spaces, the board (its Views
 * and its tab on a space's page), and Compass's own (its look).
 */
export const front: Feature[] = [webShell, chatWeb, spacesWeb, boardWeb, compassWeb];
```

`server.ts` puts the same theme in the page itself (`theme: themeOf([compassWeb])`), so the first
paint is in Compass's colours, before the code loads.

### The test

`tests/kit.ts` lets a test add the browser's features (`start(moves, { features: front })`), so it
can observe a web View as a page does. `tests/describe.test.ts` lists `boardWeb` and `compassWeb`.
The chapter's test watches the tab as Ana while things change:

```ts
// The tab, observed as Ana, as her page shows it on Launch's page.
const observed = runtime.observe<Tab>(
  "panel:board",
  { _id: launch },
  {
    actor: { ...ana, in: launch },
    viewer: { name: "Ana" },
    hints: { in: launch, mode: "page", query: {} },
  },
);
```

```ts
// A card added another way (a script, over REST) shows on the tab, without asking again.
const card = { in: launch, board: board.board._id, column: "todo", order: 1024 };
const added = await rest(ana, "POST", "collections/card", { ...card, title: "Draft the post" });
await runtime.idle();
assert.deepEqual(
  tab().props.boards[0].cards.map((c) => c.title),
  ["Draft the post"],
);
assert.match(renderToStaticMarkup(tab()), /Draft the post/);

// The Move menu calls card.move as Ana; the tab follows, tally included.
await tab().props.move(added.body.insertedId, { column: "done" });
await runtime.idle();
assert.deepEqual(
  tab().props.boards[0].cards.map((c) => [c.title, c.column]),
  [["Draft the post", "done"]],
);
assert.equal(tab().props.boards[0].done, 1);
const moved = (await store.events(0)).findLast((e) => e.type === "card.updated");
assert.equal(moved?.actor?.id, "ana");
```

It also presses "Make a board" and Delete, and checks that the record names Ana for each.

### What Pairz guarantees

- **Live by default.** The tab is observed. Any commit that changes what it read (a script, a tool,
  another window) draws it again. No fetch, no polling, no reload.
- **The page writes as the person.** A handler's `insertOne` and `deleteOne`, and its `ctx.call`,
  run as whoever is at the page, under the rules and the schema, on the record as theirs.
- **A refused field reaches its field.** A save the schema refuses names the field, and the form
  shows it there.
- **The theme is the look.** No stylesheet: the Board tab sits on the space's page beside Chats and
  Settings, in Compass's colours, because spaces reads `spaceTabs`, not the board's code.

## Review it

1. **One View per file, components in `lib/web/`, what only the browser reads in `resources/web/`**
   (AGENTS.md: "Files and names"; "Start a project"). Two Views, one component, the tab and the
   theme as resources. The Views have no hooks or state, and `front.ts` defines no feature.
2. **Views read in their body, from named queries; handlers save or call Actions** (AGENTS.md:
   "Views read; handlers save, or call Actions"). No `fetch`, no `/api/`, no effect.
3. **A plain save where it's a save, the Action where it's more** (AGENTS.md: "Plain saves are
   collection writes"). Boards and cards are written with `insertOne`, `updateOne` and `deleteOne`;
   a move is `card.move`. No `card.update` Action, and no order computed in the page.
4. **No CSS** (AGENTS.md: "Toolkit first"). No stylesheet, no `style={{…}}`, no `.pairz-*` rules.
   The look is the theme; the layout is `Grid`, `Stack` and `Card`.
5. **A delete asks first** (AGENTS.md: "A delete that asks first"): `useConfirm` with `danger` and a
   `toast`, never `window.confirm`.
6. **The dialog saves `change.update`, not the whole record** (a-business-apps-screens.md: "Common
   mistakes"), and closes after the save answered. Names match the reference and the `.d.ts`, not
   memory: `RecordDialog`, `useConfirm`, `Menu`, `spaceTabs`.

## Check it works

```sh
npm run check
```

```text
✔ Ana writes in her Personal space; North answers, for her, on the record (106.242791ms)
✔ Ana adds a card to Launch's board; only those in Launch see it (91.966833ms)
✔ a card keeps to its schema, and lands only where its writer reaches (30.081292ms)
✔ moves keep the order; a plain save can't move a card, nor put one off its board (93.007084ms)
✔ a card reaching Done counts once on its board's tally (36.51975ms)
✔ the Board tab is live, and what its handlers write is Ana's (75.898708ms)
✔ each feature imports another only through its contract, and requires it (1.946375ms)
✔ board describes itself without problems (1.624375ms)
✔ board-web describes itself without problems (0.38775ms)
✔ compass describes itself without problems (0.086458ms)
✔ compass-web describes itself without problems (0.060583ms)
ℹ tests 11
ℹ pass 11
ℹ fail 0
```

Then two windows. Run `npm run dev`, open the address in two browser windows, sign in as `ana` in
both, and open Personal, then Board. Act in one window and watch the other. A scripted run of
exactly that (`PORT=8904 npm start`, two windows of Chromium, no reloads) logged:

```text
[7.1s] A: Make a board
[7.2s] B: the board appeared, no reload
[7.2s] A: Add a card in To do
[8.0s] B: the card appeared, no reload
[8.0s] B: Move to Done
[8.7s] A: the card is in Done, and the tally says 1 done
[8.7s] B: open the card, edit its title
[9.3s] A: the new title shows, no reload
[9.3s] A: Delete
[10.2s] B: the card is gone, no reload
```

The board is named after its space, so in your Personal space it's "Personal". A shared space's
board would be "Launch". Inviting someone into a shared space is chapter 17.

## What this unlocks

- **The board, live, for people.** Whatever changes it, every open window follows.
- **One Action for the page and North.** Chapter 5's `move_card` is the same `card.move` as the Move
  menu.
- **A look without CSS.** The next screens use the same toolkit and the same theme.

## Your challenge

Add "Move to top" to a card's menu. Ask your agent for it, then review the diff: does the menu call
`card.move` with `at: "top"`, or does it compute an order itself? Only the first keeps the Action
the one place that places cards.

Next, the board for North.
