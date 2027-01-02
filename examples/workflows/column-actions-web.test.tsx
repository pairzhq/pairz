/**
 * "When a card enters", on the web (rendered, on Deno and Bun): what a
 * column does, turned on and off, run now about a card, for who may change
 * it and who only looks; its mark on the workflow; routines' own form for a new
 * one, with the card's parts to fill in; and every word the app's to say.
 */
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";
import type { ViewContext } from "../../runtime/mod.ts";
import { setWords } from "../../hosts/web/mod.ts";
import { test } from "../../testing/mod.ts";
import { englishLeft, pseudoWords } from "../../testing/words.ts";
import type { ListedRoutine } from "../../features/routines/contract.ts";
import { routinesWeb } from "../../features/routines/web.ts";
import type { LinkedCard, Workflow } from "../../packages/work/contract.ts";
import { session } from "../../hosts/web/session.ts";
import { entering } from "../../packages/work/contract.ts";
import { columnActionsWeb } from "../../packages/work/web.tsx";
import { partsOf } from "../../packages/work/features/column-actions/lib/web/actions.tsx";

const at = "2026-11-02T09:00:00.000Z";
const WORKFLOW: Workflow = {
  _id: "b1",
  in: ["s1"],
  name: "Jobs",
  columns: [{ id: "todo", name: "To do", stage: "todo" }, {
    id: "done",
    name: "Done",
    stage: "done",
  }],
  at,
  fields: [
    { id: "site", name: "Site", type: "link" },
    { id: "was", name: "Weight", type: "number", removed: true },
  ],
};
const WORK = { _id: "b1", name: "Jobs" };
/** The cards there, latest first, as `card.find` says them. */
const CARDS: LinkedCard[] = ([["a", 0], ["b", 1], ["c", 1]] as const).map(([id, column]) => ({
  _id: id,
  title: `Card ${id}`,
  own: ["s1"],
  workflow: WORK,
  column: WORKFLOW.columns[column],
}));

const routine = (more: Partial<ListedRoutine> = {}): ListedRoutine => ({
  _id: "r1",
  in: ["s1"],
  name: "Check",
  text: "Check {card.fields.site}",
  agent: "lead",
  schedule: entering("b1", "done"),
  post: "card",
  by: "ana",
  at,
  editable: true,
  left: false,
  ...more,
});

/** What the Views read, and what they call. */
function here(routines: ListedRoutine[], more: {
  whole?: boolean;
  hints?: Record<string, unknown>;
  answer?: (action: string) => unknown;
} = {}) {
  const made: [string, unknown][] = [];
  const answers: Record<string, unknown> = {
    list: routines,
    starts: [{ type: "card.updated", title: "A card changes" }],
    agents: { here: ["lead"], default: ["lead"], agents: { lead: { name: "Lead" } } },
    reached: [{ _id: "s1", name: "Work", kind: "space", can: ["read", "write"] }],
    names: { ana: "Ana" },
    rights: [{ whole: more.whole ?? true }],
  };
  const ctx = {
    db: {
      collection: () => ({
        query: (name: string) => ({ status: "ready", value: answers[name] ?? {} }),
        findOne: () => ({ status: "ready", value: WORKFLOW }),
      }),
    },
    resources: { names: { people: { collection: "profile" } } },
    viewer: { name: "ana", kind: "person" },
    hints: more.hints ?? { in: "s1" },
    show: () => null,
    call: async (action: string, input: unknown) => {
      made.push([action, input]);
      return await (more.answer?.(action) ?? {});
    },
  } as unknown as ViewContext<ReactNode>;
  return { made, ctx };
}

/** A page of its own, where what's shown can be used. */
async function page(run: (render: (node: ReactNode) => Promise<void>) => Promise<void>) {
  const window = new Window();
  Object.assign(window.HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  const globals = {
    window,
    document: window.document,
    IS_REACT_ACT_ENVIRONMENT: true,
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

const button = (words: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => (b.getAttribute("aria-label") ?? b.textContent) === words)!;
const click = (element: HTMLElement) => act(async () => element.click());
const said = () =>
  [...document.querySelectorAll("main style")].reduce(
    (text, style) => text.replace(style.textContent!, ""),
    document.querySelector("main")!.textContent!,
  );

const actions = (ctx: ViewContext<ReactNode>) =>
  columnActionsWeb.views!["column.actions"]!({ workflow: "b1", column: "done" }, ctx) as ReactNode;
const form = (ctx: ViewContext<ReactNode>, item = {}) =>
  routinesWeb.views!["routine.form"]!(item, ctx) as ReactNode;

test("a column's actions: what each does and how it went, turned on and off", () =>
  page(async (render) => {
    const { ctx, made } = here([
      routine({ last: { at, outcome: "failed", error: "The printer is off." } }),
      routine({
        _id: "r2",
        name: "Stamp",
        text: undefined,
        agent: undefined,
        tool: { name: "stamp" },
        paused: at,
        pausedFor: "Its column was taken off “Jobs”.",
      }),
      routine({ _id: "r3", name: "Elsewhere", schedule: entering("b1", "todo") }),
      routine({ _id: "r4", name: "Another workflow's", schedule: entering("b2", "done") }),
    ], {
      answer: (action) => action === "routine.run" ? { outcome: "sent", thread: "t1" } : {},
    });
    await render(actions(ctx));
    const names = [...document.querySelectorAll<HTMLAnchorElement>(".column-action-name")];
    assert.deepEqual(names.map((a) => [a.textContent, a.getAttribute("href")]), [
      ["Check", "/routine/r1"],
      ["Stamp", "/routine/r2"],
    ]);
    for (
      const words of [
        "Asks Lead: Check {card.fields.site}",
        "Runs as Ana",
        "it didn't go",
        "The printer is off.",
        "Uses stamp",
        "Paused: Its column was taken off “Jobs”.",
      ]
    ) assert.ok(said().includes(words), words);

    await click(button("Whether “Check” is on"));
    await click(button("Whether “Stamp” is on"));
    assert.deepEqual(made, [
      ["routine.pause", { routine: "r1" }],
      ["routine.resume", { routine: "r2" }],
    ]);
    assert.ok(button("Add another"));
  }));

test("Run now is about a card of the workflow: this column's first, as it shows them", () =>
  page(async (render) => {
    const { ctx, made } = here([], { answer: () => ({ outcome: "sent", thread: "t1" }) });
    const item = { routine: "r1", workflow: "b1", column: "done" };
    // What it reads as it shows, over the page's own connection.
    session.client = {
      observe: () => ({
        ready: Promise.resolve(),
        get: () => ({ status: "ready", value: CARDS }),
        subscribe: () => () => {},
        close: () => {},
      }),
    } as unknown as typeof session.client;
    await render(columnActionsWeb.views!["column.run"]!(item, ctx) as ReactNode);
    await act(async () => await Promise.resolve());
    const options = [...document.querySelectorAll('[role="option"]')];
    assert.deepEqual(options.map((o) => o.textContent), ["Card b", "Card c", "Card a (To do)"]);
    await click(options[2] as HTMLElement);
    await click(button("Run now"));
    assert.deepEqual(made, [
      ["routine.run", { routine: "r1", about: { collection: "card", id: "a" } }],
    ]);
    assert.ok(document.querySelector('a[href="/thread/t1?in=s1"]'));
    delete session.client;
  }));

test("who may only look sees what a column does, and nothing to press", () =>
  page(async (render) => {
    const { ctx } = here([routine({ editable: false })], { whole: false });
    await render(actions(ctx));
    assert.ok(said().includes("Asks Lead"));
    assert.equal(document.querySelectorAll("button").length, 0);
    assert.ok(document.querySelector('a[href="/routine/r1"]'));
    await render(actions(here([], { whole: false }).ctx));
    assert.ok(said().includes("Starts nothing."));
    assert.equal(document.querySelectorAll("button").length, 0);
  }));

test("a column with actions is marked, whoever made them", () => {
  const items = columnActionsWeb.resources!.workflowColumnItems as Record<string, {
    title: string;
    marks(workflow: Workflow, ctx: ViewContext): Record<string, string>;
  }>;
  const { ctx } = here([
    routine(),
    routine({
      _id: "r2",
      schedule: {
        kind: "event",
        on: ["card.updated"],
        where: { $and: [{ "doc.workflow": { $eq: "b1" } }, { "doc.column": { $in: ["done"] } }] },
      },
    }),
    routine({ _id: "r3", schedule: { kind: "hours", every: 1 } }),
    routine({ _id: "r4", schedule: { ...entering("b1", "todo"), on: ["job.updated"] } }),
  ]);
  assert.equal(items.actions.title, "When a card enters");
  assert.deepEqual(items.actions.marks(WORKFLOW, ctx), { done: "2 actions" });
});

test("a new action is routines' own form: when is said already, the card's parts are offered", () =>
  page(async (render) => {
    const done: string[] = [];
    const { ctx, made } = here([routine()], {
      hints: {
        in: "s1",
        schedule: entering("b1", "done"),
        parts: partsOf(WORKFLOW),
        done: (id: string) => done.push(id),
        cancel: () => done.push("cancelled"),
      },
      answer: (action) =>
        action === "routine.tools"
          ? [{ name: "stamp", description: "Stamps." }]
          : { routine: "new" },
    });
    await render(form(ctx));
    assert.ok(!said().includes("When something happens"));
    // The workflow's fields too, but one that's off it.
    assert.deepEqual(
      [...document.querySelectorAll(".routine-parts button")].map((b) => b.textContent),
      ["Title", "Description", "Owner", "Due date", "Labels", "Site"],
    );
    const text = document.querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(text), "value")!.set!.call(
        text,
        "Check  now",
      );
      text.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
    text.setSelectionRange(6, 6);
    await click(button("Site"));
    assert.equal(text.value, "Check {card.fields.site} now");
    // Paused until someone turns it on.
    const on = [...document.querySelectorAll("label")].find((l) => l.textContent === "On")!;
    await click(on.querySelector("input")!);
    assert.ok(said().includes("Saved paused"));
    await act(async () => document.querySelector("form")!.requestSubmit());
    assert.deepEqual(made, [["routine.create", {
      in: "s1",
      text: "Check {card.fields.site} now",
      agent: "lead",
      schedule: entering("b1", "done"),
      post: "card",
      paused: true,
    }]]);
    assert.deepEqual(done, ["new"]);

    // A tool: those that work an event starts may use.
    await render(null);
    await render(form(ctx));
    await click(button("Use a tool"));
    assert.deepEqual(made.at(-1), ["routine.tools", { in: "s1", event: true }]);
    assert.ok(said().includes("stamp"));

    // Changing one keeps when it starts, and says only what changed.
    await render(form(ctx, { _id: "r1" }));
    assert.equal(document.querySelector("textarea")!.value, "Check {card.fields.site}");
    assert.ok(!said().includes("Saved paused"));
    await click(button("Cancel"));
    assert.deepEqual(done, ["new", "cancelled"]);
  }));

test("every word is the app's to say", () =>
  page(async (render) => {
    const back = setWords(pseudoWords("columnActions"));
    try {
      let all = "";
      for (const last of ["sent", "waiting"] as const) {
        const { ctx } = here([
          routine({ last: { at, outcome: last } }),
          routine({ _id: "r2", paused: at, text: undefined, agent: undefined, routine: "r1" }),
          routine({ _id: "r3", left: true, text: undefined, agent: undefined, routine: "gone" }),
        ]);
        await render(actions(ctx));
        await click(
          [...document.querySelectorAll<HTMLButtonElement>(".column-action-ways button")][0],
        );
        all += document.querySelector("main")!.innerHTML;
      }
      await render(actions(here([]).ctx));
      all += document.querySelector("main")!.innerHTML;
      assert.deepEqual(
        englishLeft(all.replace(/ class="[^"]*"/g, ""), "columnActions"),
        [],
      );
    } finally {
      back();
    }
  }));
