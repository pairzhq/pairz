/**
 * A workflow's own fields on the web, as people use them (rendered, on Deno and
 * Bun): a card's inputs, one per type, named, saying what's needed and what
 * doesn't fit; the form that sets a workflow's fields, and a new workflow's; the
 * question before one that's in use goes; the workflow's cards and its filters;
 * and what another feature adds to a column's menu.
 */
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ViewContext } from "pairz";
import { test } from "pairz/testing";
import type { Card, Workflow } from "../../features/workflows/contract.ts";
import { NewWorkflow } from "../../features/workflows/lib/web/workflow-head.tsx";
import { BoardView } from "../../features/workflows/lib/web/board-view.tsx";
import { CardSheet } from "../../features/workflows/lib/web/card-sheet.tsx";
import { columnItems } from "../../features/workflows/lib/web/column.tsx";
import { SetupView } from "../../features/workflows/lib/web/setup.tsx";
import { FieldsSetup } from "../../features/workflows/lib/web/fields-editor.tsx";

const WORKFLOW: Workflow = {
  _id: "b1",
  in: ["s1"],
  name: "Jobs",
  columns: [{ id: "todo", name: "To do", stage: "todo" }, {
    id: "done",
    name: "Done",
    stage: "done",
  }],
  at: "2026-10-29T10:00:00Z",
  fields: [
    { id: "site", name: "Site", type: "link", required: true },
    { id: "pages", name: "Pages", type: "number" },
    { id: "day", name: "Day", type: "date" },
    {
      id: "size",
      name: "Size",
      type: "choice",
      options: [{ id: "s", name: "Small" }, { id: "xl", name: "Huge", removed: true }],
    },
    { id: "ok", name: "Agreed", type: "checkbox" },
    { id: "notes", name: "Notes", type: "text" },
    { id: "was", name: "Weight", type: "number", removed: true },
  ],
};

const CARD: Card = {
  _id: "c1",
  in: ["s1"],
  own: ["s1"],
  workflow: "b1",
  column: "todo",
  order: 1024,
  title: "A site",
  at: "2026-10-29T10:00:00Z",
  fields: { site: "https://example.com/a", pages: 12, size: "xl", was: 3 },
};

const OLD: Workflow = { ...WORKFLOW, fields: undefined };

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What's called, and what answers it (a refusal thrown). */
function calls(answer: (action: string, input: Record<string, unknown>) => unknown = () => ({})) {
  const made: [string, Record<string, unknown>][] = [];
  const call = (async (action: string, input: Record<string, unknown>) => {
    made.push([action, input]);
    return await answer(action, input);
  }) as Call;
  return { made, call };
}

/** A page of its own, a wide screen's, where what's shown can be used. */
async function page(run: (render: (node: ReactNode) => Promise<void>) => Promise<void>) {
  const window = new Window();
  // happy-dom has no popovers: a menu's items are there to press all the same.
  Object.assign(window.HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  const globals = {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
    matchMedia: () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
    requestAnimationFrame: (then: () => void) => setTimeout(then, 0),
  };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
  }
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  try {
    await run(async (node) => {
      await act(() => root.render(node));
    });
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

const by = <E extends HTMLElement = HTMLInputElement>(name: string, tag = "") =>
  document.querySelector<E>(`${tag}[aria-label="${name}"]`)!;
const button = (words: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === words)!;
const click = (element: HTMLElement) => act(async () => element.click());
const box = (words: string) =>
  [...document.querySelectorAll("label")].find((l) => l.textContent === words)!
    .querySelector("input")!;

/** Changes a control as typing in it, or choosing, does. */
const type = (element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(
      element,
      value,
    );
    const event = element.tagName === "SELECT" ? "change" : "input";
    element.dispatchEvent(new window.Event(event, { bubbles: true }));
  });
const leave = (element: HTMLElement) =>
  act(async () => {
    element.dispatchEvent(new window.FocusEvent("focusout", { bubbles: true }));
  });
const submit = () =>
  act(async () =>
    document.querySelector<HTMLFormElement>("form.card-sheet, form.board-setup-form")!
      .requestSubmit()
  );

/** Where it's shown: what a control reads for itself isn't here. */
const ctx = { hints: {} } as unknown as ViewContext<ReactNode>;
const WHOSE = { spaces: [{ _id: "s1", name: "Work" }], all: true };

const sheet = (workflow: Workflow, card: Card | undefined, call: Call, can = true) => (
  <CardSheet
    workflow={workflow}
    card={card}
    people={[]}
    labels={[]}
    today="2026-10-29"
    can={can}
    whole={can}
    ctx={ctx}
    whose={WHOSE}
    place="s1"
    call={call}
    onClose={() => {}}
    onMove={async () => {}}
  />
);

test("a card's sheet has an input for each of the workflow's fields, saved as it's chosen or left", () =>
  page(async (render) => {
    const { made, call } = calls();
    await render(sheet(WORKFLOW, CARD, call));
    assert.equal(by("Site").value, "https://example.com/a");
    assert.equal(by("Site").type, "url");
    assert.equal(by("Pages").value, "12");
    assert.equal(by("Pages").type, "number");
    assert.equal(by("Day").type, "date");
    assert.equal(by("Agreed").checked, false);
    assert.equal(by("Notes").tagName, "TEXTAREA");
    // Taken off the workflow: not here, though the card keeps it.
    assert.equal(by("Weight"), null);
    // A choice taken off shows on the card that has it.
    const size = by<HTMLSelectElement>("Size");
    assert.deepEqual([...size.options].map((o) => o.textContent), [
      "None",
      "Small",
      "Huge (an old choice)",
    ]);
    assert.equal(size.value, "xl");
    const link = document.querySelector<HTMLAnchorElement>('a[aria-label="Open Site"]')!;
    assert.equal(link.getAttribute("href"), "https://example.com/a");
    assert.equal(link.rel, "noopener noreferrer");
    assert.equal(
      document.querySelector(".card-field dt")!.textContent,
      "Site*, Needed before it leaves To do",
    );

    await type(size, "s");
    await type(by("Day"), "2026-11-02");
    await click(by("Agreed"));
    await type(by("Pages"), "14.5");
    assert.equal(made.length, 3);
    await leave(by("Pages"));
    await type(by("Pages"), "");
    await leave(by("Pages"));
    await type(by("Site"), "example.org/b");
    await leave(by("Site"));
    // As it was: nothing to save.
    await type(by("Notes"), "  ");
    await leave(by("Notes"));
    assert.deepEqual(made.map(([action, { card, fields }]) => [action, card, fields]), [
      ["card.update", "c1", { size: "s" }],
      ["card.update", "c1", { day: "2026-11-02" }],
      ["card.update", "c1", { ok: true }],
      ["card.update", "c1", { pages: 14.5 }],
      ["card.update", "c1", { pages: null }],
      ["card.update", "c1", { site: "https://example.org/b" }],
    ]);
  }));

test("a value that doesn't fit stays, saying why, by its input", () =>
  page(async (render) => {
    const { made, call } = calls(() => {
      throw new Error("“Pages” holds a number.");
    });
    await render(sheet(WORKFLOW, CARD, call));
    await type(by("Site"), "javascript:alert(1)");
    await leave(by("Site"));
    assert.equal(made.length, 0);
    const site = by("Site");
    assert.equal(site.getAttribute("aria-invalid"), "true");
    assert.equal(
      document.getElementById(site.getAttribute("aria-describedby")!)!.textContent,
      "A link starts with https:// or http://.",
    );
    assert.equal(site.value, "javascript:alert(1)");
    // What the workflow refuses, in its words.
    await type(by("Pages"), "3");
    await leave(by("Pages"));
    assert.equal(made.length, 1);
    assert.match(document.body.textContent!, /“Pages” holds a number\./);
    assert.equal(by("Pages").value, "3");
  }));

test("a new card is made with its fields, never without one that doesn't fit", () =>
  page(async (render) => {
    const { made, call } = calls();
    await render(sheet(WORKFLOW, undefined, call));
    await type(by("The card's title", "textarea"), "Their site");
    await type(by("Site"), "nope nope");
    await leave(by("Site"));
    await click(button("Create card"));
    assert.equal(made.length, 0);
    assert.equal(document.activeElement, by("Site"));
    await type(by("Site"), "https://example.com");
    await leave(by("Site"));
    await type(by<HTMLSelectElement>("Size"), "s");
    await type(by("Pages"), "2");
    await leave(by("Pages"));
    await type(by("Pages"), "");
    await leave(by("Pages"));
    await click(button("Create card"));
    assert.deepEqual(made, [["card.create", {
      workflow: "b1",
      title: "Their site",
      in: ["s1"],
      column: "todo",
      fields: { site: "https://example.com", size: "s" },
    }]]);
  }));

test("who can't change a card reads its values; a workflow from before shows none", () =>
  page(async (render) => {
    const { call } = calls();
    await render(sheet(WORKFLOW, CARD, call, false));
    const link = document.querySelector<HTMLAnchorElement>("a.card-field-link")!;
    assert.equal(link.getAttribute("href"), "https://example.com/a");
    assert.equal(link.textContent, "example.com/a");
    assert.equal(link.rel, "noopener noreferrer");
    assert.match(document.body.textContent!, /Huge \(an old choice\)/);
    assert.equal(document.querySelector("input, select"), null);
    // A link that isn't the web's is never one to press.
    const odd = { ...CARD, fields: { site: "javascript:alert(1)" } };
    await render(sheet(WORKFLOW, odd, call, false));
    assert.equal(document.querySelector("a.card-field-link"), null);
    await render(sheet(OLD, { ...CARD, fields: undefined }, call));
    assert.equal(document.querySelector(".card-field"), null);
  }));

test("a workflow's fields: named, moved, given a type and options, taken off, brought back", () =>
  page(async (render) => {
    const { made, call } = calls();
    await render(<FieldsSetup workflow={WORKFLOW} workflows={[]} can call={call} />);
    const names = () =>
      [...document.querySelectorAll<HTMLInputElement>('[aria-label="Its name"]')]
        .map((i) => i.value);
    assert.deepEqual(names(), ["Site", "Pages", "Day", "Size", "Agreed", "Notes"]);
    assert.equal(button("Move Site up").disabled, true);
    assert.equal(button("Move Notes down").disabled, true);
    await click(button("Move Pages up"));
    await click(button("Take off Day"));
    await click(button("Take off Notes"));
    await click(button("Bring back Weight"));
    assert.deepEqual(names(), ["Pages", "Site", "Size", "Agreed", "Weight"]);
    assert.ok(button("Bring back Day"));
    // The choice's: one renamed, one added with Enter.
    await type(by("Option 1"), "Tiny");
    await act(async () => {
      by("Option 1").dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    });
    await type(by("Option 2"), "Medium");
    // One added and left nameless keeps the form open; named, it's saved.
    await click(button("Add a field"));
    const last = () =>
      [...document.querySelectorAll<HTMLSelectElement>('[aria-label="What it holds"]')].at(-1)!;
    await type(last(), "choice");
    await type(
      [...document.querySelectorAll<HTMLInputElement>('[aria-label="Option 1"]')].at(-1)!,
      "One",
    );
    await submit();
    assert.equal(made.length, 0);
    assert.match(document.body.textContent!, /Give it a name\./);
    await type(
      [...document.querySelectorAll<HTMLInputElement>('[aria-label="Its name"]')].at(-1)!,
      "Kind",
    );
    await submit();
    assert.deepEqual(made, [["workflow.update", {
      workflow: "b1",
      fields: [
        { id: "pages", name: "Pages", type: "number", required: false },
        { id: "site", name: "Site", type: "link", required: true },
        {
          id: "size",
          name: "Size",
          type: "choice",
          required: false,
          options: [{ id: "s", name: "Tiny" }, { name: "Medium" }],
        },
        { id: "ok", name: "Agreed", type: "checkbox", required: false },
        { id: "was", name: "Weight", type: "number", required: false },
        { name: "Kind", type: "choice", required: false, options: [{ name: "One" }] },
      ],
    }]]);
    // Saved: it's the workflow's own again.
    assert.equal(button("Save"), undefined);
  }));

test("a field someone adds while the form is open isn't taken off by saving it", () =>
  page(async (render) => {
    const { made, call } = calls();
    await render(<FieldsSetup workflow={OLD} workflows={[]} can call={call} />);
    await click(button("Add a field"));
    await type(by("Its name"), "Mine");
    const theirs = { ...OLD, fields: [{ id: "new", name: "New", type: "text" as const }] };
    await render(<FieldsSetup workflow={theirs} workflows={[]} can call={call} />);
    await submit();
    assert.deepEqual((made[0][1].fields as { id: string }[]).map((f) => f.id), [
      undefined,
      "new",
    ]);
  }));

test("taking off a field in use asks first, saying what uses it", () =>
  page(async (render) => {
    const uses = "“Pages” is used by the price “Per page”.";
    const { made, call } = calls((_action, input) => {
      if (input.confirm) return {};
      throw Object.assign(new Error(`${uses} Confirm to take it off anyway.`), {
        code: "in_use",
        detail: { uses },
      });
    });
    await render(<FieldsSetup workflow={WORKFLOW} workflows={[]} can call={call} />);
    await click(button("Take off Pages"));
    await submit();
    const asked = document.querySelector('[role="alertdialog"]')!.textContent!;
    assert.match(asked, /Take it off anyway\?/);
    assert.ok(asked.includes(uses));
    // Kept: the form stays as it was, and nothing changed.
    await click(button("Keep it"));
    assert.equal(made.length, 1);
    assert.ok(button("Save"));
    await submit();
    await click(button("Take it off"));
    assert.deepEqual(made.map(([, input]) => !!input.confirm), [false, false, true]);
    assert.equal(button("Save"), undefined);
  }));

test("a new workflow is made with its fields", () =>
  page(async (render) => {
    const { made, call } = calls(() => ({ workflow: "b2" }));
    await render(
      <NewWorkflow ctx={ctx} space="s1" where="Work" onClose={() => {}} call={call} open={false} />,
    );
    await type(by("The workflow's name"), "Reviews");
    await click(button("Add a field"));
    await type(by("Its name"), "Score");
    await type(by<HTMLSelectElement>("What it holds"), "number");
    await click(box("Needed before a card leaves the first column"));
    // One added and never written in is no field.
    await click(button("Add a field"));
    await submit();
    assert.deepEqual(made, [["workflow.create", {
      in: "s1",
      name: "Reviews",
      fields: [{ name: "Score", type: "number", required: true }],
    }]]);
  }));

// A day shows its year only when it's another one.
const SOON = `${new Date().getFullYear()}-11-02`;
const view = (props: Partial<Parameters<typeof BoardView>[0]> = {}) => (
  <BoardView
    workflow={WORKFLOW}
    cards={[
      { ...CARD, fields: { ...CARD.fields, ok: true } },
      { ...CARD, _id: "c2", title: "Another", fields: { size: "s", ok: true, day: SOON } },
      { ...CARD, _id: "c3", title: "Bare", fields: undefined },
    ]}
    people={[]}
    spaces={[]}
    can
    setUp
    rights={{ s1: { write: true, whole: true } }}
    ctx={ctx}
    whose={WHOSE}
    place="s1"
    mode="page"
    call={calls().call}
    {...props}
  />
);

test("the workflow shows two of a card's values, and filters by a choice, a box and words", () =>
  page(async (render) => {
    await render(view());
    const cards = () =>
      [...document.querySelectorAll("[data-card]")].map((c) => c.getAttribute("data-card"));
    const values = (id: string) =>
      [...document.querySelectorAll(`[data-card="${id}"] .board-card-field`)].map((f) =>
        f.textContent
      );
    assert.deepEqual(values("c1"), ["Site:example.com/a", "Pages:12"]);
    assert.deepEqual(values("c2"), ["Day:Nov 2", "Size:Small"]);
    assert.deepEqual(values("c3"), []);
    await click(button("Fields"));
    await click(button("Size: Small"));
    assert.deepEqual(cards(), ["c2"]);
    await click(button("Size: Huge (an old choice)"));
    assert.deepEqual(cards(), ["c1", "c2"]);
    await type(by("Filter cards by words"), "example.com");
    assert.deepEqual(cards(), ["c1"]);
    await click(button("Clear"));
    assert.deepEqual(cards(), ["c1", "c2", "c3"]);
    await click(button("Agreed: No"));
    assert.deepEqual(cards(), ["c3"]);
  }));

test("a workflow from before shows as it did: no fields, no filter for them", () => {
  const shown = renderToStaticMarkup(view({ workflow: OLD }));
  assert.doesNotMatch(shown, /board-card-fields|>Fields</);
  assert.match(shown, /Another/);
});

test("while every card comes to say who sees it, Setup says how far it is", () => {
  const places = ["s1", "s2"].map((id) => ({
    _id: id,
    name: `Space ${id}`,
    kind: "shared",
    can: ["read", "write"],
  }));
  const shown = (more: Partial<Workflow>) =>
    renderToStaticMarkup(
      <SetupView
        ctx={ctx}
        workflow={{ ...WORKFLOW, in: ["s1", "s2"], watch: ["s2"], ...more }}
        workflows={[]}
        place="*"
        places={places}
        can={false}
        items={[]}
        counts={{}}
        onDelete={() => {}}
      />,
    );
  assert.match(shown({ watching: 1_000 }), /role="status"[^]*Under way: 1,?000 cards so far\./);
  assert.match(shown({}), /Space s2/);
  assert.doesNotMatch(shown({}), /Under way/);
});

test("what other features set for a column, in their order: a mark that leads to Setup", () =>
  page(async (render) => {
    const items = columnItems(
      {
        later: { title: "Later", view: "x.later", order: 2 },
        gone: null,
        action: {
          title: "When a card enters",
          view: "routine.column",
          icon: "play",
          order: 1,
          marks: (workflow: Workflow) => ({ [workflow.columns[1].id]: "2 actions" }),
        },
      },
      WORKFLOW,
      ctx,
      "s1",
    );
    assert.deepEqual(items.map((i) => i.title), ["When a card enters", "Later"]);
    assert.deepEqual(columnItems(undefined, WORKFLOW, ctx, "s1"), []);
    // For those who only look too.
    await render(view({ columnItems: items, can: false, setUp: false }));
    const marks = document.querySelectorAll<HTMLAnchorElement>(".board-column-mark");
    assert.equal(marks.length, 1);
    assert.equal(marks[0].getAttribute("aria-label"), "When a card enters: 2 actions");
    assert.match(marks[0].getAttribute("href")!, /setup=done/);
    await click(button("To do: more"));
    const setup = [...document.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]')]
      .find((i) => i.textContent === "Setup")!;
    assert.match(setup.getAttribute("href")!, /setup=todo/);
  }));

test("taking off a column in use asks first, too", () =>
  page(async (render) => {
    const { made, call } = calls((_action, input) => {
      if (input.confirm) return {};
      throw Object.assign(new Error("In use."), {
        code: "in_use",
        detail: { uses: "“Done” is used by the routine “Send it”." },
      });
    });
    await render(view({ call }));
    await click(button("Done: more"));
    await click(
      [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')]
        .find((i) => i.textContent === "Remove column")!,
    );
    assert.match(document.body.textContent!, /is used by the routine “Send it”/);
    await click(button("Take it off"));
    assert.deepEqual(made.map(([action, { columns, confirm }]) => [action, columns, confirm]), [
      ["workflow.update", [WORKFLOW.columns[0]], undefined],
      ["workflow.update", [WORKFLOW.columns[0]], true],
    ]);
  }));
