/**
 * A workflow's page shows a finished column's latest cards, more with "Show
 * older", all of them once someone goes to the filters, and the card its
 * address asks for, however old; a card moved there lands where it's put
 * (rendered, on Deno and Bun, on the page's own reads).
 */
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { act } from "react";
import { defineFeature, type Runtime } from "../../runtime/mod.ts";
import { LazyView } from "../../hosts/web/mod.ts";
import { session } from "../../hosts/web/session.ts";
import { test } from "../../testing/mod.ts";
import { LATEST } from "../../packages/work/features/workflows/lib/cards.ts";
import {
  ana,
  finished,
  inColumn,
  start,
  stores,
} from "../../packages/work/tests/workflows/start.ts";
import { workflowsWeb } from "../../packages/work/web.tsx";

/** The workflow's page on a connection of Ana's own, used as it is in a browser. */
async function onPage(
  rt: Runtime,
  workflow: string,
  query: Record<string, string>,
  run: () => Promise<void>,
  kind = "workflow",
) {
  const window = new Window();
  Object.assign(window.HTMLElement.prototype, {
    showPopover() {},
    hidePopover() {},
    showModal() {},
  });
  const globals = {
    window,
    document: window.document,
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: (then: () => void) => setTimeout(then, 0),
  };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
  }
  session.viewer = { name: "ana", kind: "person" };
  session.client = {
    observe: (kind: string, item: unknown, options: Record<string, unknown>) =>
      rt.observe(kind, item, { ...options, actor: ana }),
  } as unknown as typeof session.client;
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(
    document.body.appendChild(document.createElement("main")) as unknown as Element,
  );
  try {
    await act(() =>
      root.render(<LazyView kind={kind} item={{ _id: workflow }} hints={{ query }} />)
    );
    await run();
  } finally {
    await act(() => root.unmount());
    delete session.client;
    delete session.viewer;
    await window.happyDOM.close();
    for (const key of Object.keys(globals)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

/** Waits, as what's read comes, until `said` is `wanted`. */
async function until(said: () => unknown, wanted: unknown) {
  for (let i = 0; i < 100 && JSON.stringify(said()) !== JSON.stringify(wanted); i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  }
  assert.deepEqual(said(), wanted);
}

const counts = () =>
  [...document.querySelectorAll(".board-column-count")].map((c) => c.textContent).join(" ");
const shown = () =>
  [...document.querySelectorAll("[data-column=done] [data-card]")].map((c) =>
    c.getAttribute("data-card")
  );
const older = () =>
  [...document.querySelectorAll<HTMLButtonElement>("button")]
    .find((b) => b.textContent === "Show older");

const web = defineFeature({ name: "workflows-on-the-web", views: workflowsWeb.views });

test("a workflow's page shows a finished column's latest cards, and older ones when asked", async () => {
  const rt = await start(stores.memory, [web]);
  try {
    const { workflow, ids, add } = await finished(rt, 2 * LATEST + 5);
    await onPage(rt, workflow, {}, async () => {
      await until(counts, "0 0 1 0 0 50+");
      const latest = ids.toReversed();
      assert.deepEqual(shown(), latest.slice(0, LATEST), "the latest finished is on top");
      assert.match(document.querySelector(".board-count")!.textContent!, /^51\+ cards$/);
      // Older ones show under those, as does what asks for them.
      assert.ok(document.querySelector("[data-column=done] .board-list")!.lastElementChild!
        .contains(older()!));
      await act(() => older()!.click());
      await until(counts, "0 0 1 0 0 100+");
      assert.deepEqual(shown(), latest.slice(0, 2 * LATEST));
      // What's finished meanwhile shows at once, and pushes the last of those shown to the older.
      let fresh = "";
      await act(async () => {
        fresh = await add("Just done", "done");
      });
      await until(() => shown()[0], fresh);
      assert.deepEqual(shown(), [fresh, ...latest.slice(0, 2 * LATEST - 1)]);
      await until(counts, "0 0 1 0 0 100+");
      await act(() => older()!.click());
      await until(counts, "0 0 1 0 0 106");
      assert.deepEqual(shown(), [fresh, ...latest]);
      assert.equal(older(), undefined);
    });
    await onPage(rt, workflow, {}, async () => {
      await until(counts, "0 0 1 0 0 50+");
      // The filters go through every card.
      const search = document.querySelector<HTMLInputElement>('[type="search"]')!;
      await act(() => {
        search.dispatchEvent(new window.FocusEvent("focusin", { bubbles: true }));
      });
      await until(counts, "0 0 1 0 0 106");
    });
    // A link to an old card opens it.
    await onPage(rt, workflow, { card: ids[0] }, async () => {
      await until(counts, "0 0 1 0 0 51+");
      assert.ok(
        [...document.querySelectorAll("textarea, input, h2")].some((e) =>
          (e as HTMLInputElement).value === "Done 1" || e.textContent === "Done 1"
        ),
      );
    });
  } finally {
    await rt.close();
  }
});

test("a workflow with few finished cards shows them all, and nothing to ask for", async () => {
  const rt = await start(stores.memory, [web]);
  try {
    const { workflow } = await finished(rt, LATEST);
    await onPage(rt, workflow, {}, async () => {
      await until(counts, `0 0 1 0 0 ${LATEST}`);
      assert.equal(older(), undefined);
    });
  } finally {
    await rt.close();
  }
});

test("a finished card carried to a place, or sent to the top or bottom, lands where people see it", async () => {
  const rt = await start(stores.memory, [web]);
  try {
    const { space, workflow, ids: [one, two, three, four] } = await finished(rt, 4);
    const kept = async () => (await inColumn(rt, space, "done")).map((c) => c._id);
    const press = async (card: string, ...keys: string[]) => {
      for (const key of keys) {
        await act(() => {
          document.getElementById(`card-${card}`)!
            .dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true }));
        });
      }
    };
    const choose = async (card: string, item: string) => {
      const chosen = [
        ...document.querySelectorAll<HTMLElement>(`[data-card="${card}"] [role=menuitem]`),
      ]
        .find((e) => e.textContent === item)!;
      await act(() => chosen.click());
    };
    await onPage(rt, workflow, {}, async () => {
      await until(shown, [four, three, two, one]);
      const lands = async (wanted: string[]) => {
        await until(shown, wanted);
        // There it stays, once the workflow has said so too.
        await act(() => new Promise((resolve) => setTimeout(resolve, 60)));
        assert.deepEqual(shown(), wanted);
        assert.deepEqual(await kept(), wanted);
      };
      await press(four, " ", "ArrowDown", " ");
      await lands([three, four, two, one]);
      await press(one, " ", "ArrowUp", "ArrowUp", " ");
      await lands([three, one, four, two]);
      await press(three, " ", "ArrowDown", "ArrowDown", "ArrowDown", " ");
      await lands([one, four, two, three]);
      await choose(two, "Move to the top");
      await lands([two, one, four, three]);
      await choose(two, "Move to the bottom");
      await lands([one, four, three, two]);
    });
  } finally {
    await rt.close();
  }
});

test("an address from before workflows had their name leads to the workflow's page", async () => {
  const rt = await start(stores.memory, [web]);
  const was = Object.getOwnPropertyDescriptor(globalThis, "location");
  const went: string[] = [];
  const location = { replace: (path: string) => void went.push(path) };
  Object.defineProperty(globalThis, "location", { configurable: true, value: location });
  try {
    await onPage(
      rt,
      "88bb76a8156a",
      {},
      () => until(() => went, ["/workflow/88bb76a8156a"]),
      "board",
    );
    went.length = 0;
    await onPage(
      rt,
      "88bb76a8156a",
      { card: "295b30f68a9f", in: "lab" },
      () => until(() => went, ["/workflow/88bb76a8156a?in=lab&card=295b30f68a9f"]),
      "board",
    );
  } finally {
    if (was) Object.defineProperty(globalThis, "location", was);
    else Reflect.deleteProperty(globalThis, "location");
    await rt.close();
  }
});
