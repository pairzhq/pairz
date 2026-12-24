/**
 * Installing a plugin on its page, as `pluginsWeb` draws it: opened from its
 * row, its dialog with its prices and its routines' switch, the Action it
 * calls, what it says once it's there, and going on after it stopped. And
 * where one's offered unasked: a space just made, and the org's welcome.
 */
import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { Window } from "happy-dom";
import { act, type ReactNode } from "react";
import type { ViewContext } from "../../runtime/mod.ts";
import { ItemsOf } from "../../hosts/web/mod.ts";
import { test } from "../../testing/mod.ts";
import type { Imported, Install, Listed, Shown, Started } from "../../packages/plugins/contract.ts";
import { pluginsWeb } from "../../packages/plugins/web.tsx";

const view = pluginsWeb.views!["plugins.space"]!;

const listed: Listed = {
  plugin: "reviews",
  title: "Reviews",
  version: "1.0.0",
  state: "offered",
  adds: { agents: 2, boards: 1, routines: 1 },
  charges: true,
};

const shown = (more: Partial<Shown> = {}): Shown => ({
  plugin: "reviews",
  title: "Reviews",
  version: "1.0.0",
  state: "offered",
  manage: true,
  offered: true,
  adds: {
    skills: [],
    agents: [{ name: "Reader", tools: [] }, { name: "Checker", tools: [] }],
    boards: [{ name: "Jobs", columns: ["To do", "Done"], fields: [] }],
    routines: [{ name: "Weekly summary" }],
  },
  reaches: {
    integrations: [{ name: "search", url: "https://s.example.com/mcp", tools: ["find"] }],
    tools: [],
    agents: [],
  },
  charges: [{ name: "done", title: "A finished review", price: 5, per: "once" }],
  parts: 5,
  made: 0,
  problems: [],
  offers: [],
  edited: [],
  ...more,
});

const stopped: Install = {
  _id: "reviews@s1",
  plugin: "reviews",
  title: "Reviews",
  version: "1.0.0",
  digest: "d",
  scope: "space",
  space: "s1",
  by: "person:ana",
  state: "installing",
  problem: "No power.",
  parts: { boards: { jobs: "b1" }, agents: { reader: "reader" } },
  hashes: {},
  said: {},
  agreed: { tools: [], agents: [], integrations: [], events: [], starts: [], charges: [] },
  found: {},
  tried: {},
  rev: 3,
  at: "2026-01-01T00:00:00.000Z",
};

/** Where the page went. */
let went: string[] = [];

/** Runs in a page of its own (happy-dom), with React drawing in it. */
async function page(run: (render: (node: ReactNode) => Promise<void>) => Promise<void>) {
  const window = new Window({ url: "http://localhost/space/s1?tab=plugins" });
  went = [];
  const location = { assign: (path: string) => void went.push(path) };
  const globals = { window, document: window.document, location, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
  }
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  try {
    await run(async (node) => await act(async () => await root.render(node)));
  } finally {
    await act(() => root.unmount());
    await window.happyDOM.close();
    for (const key of Object.keys(globals)) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

const reads = () => document.body.textContent ?? "";

const press = async (words: string) => {
  const found = [...document.querySelectorAll("button, a, label")].filter((one) =>
    one.textContent?.trim() === words || one.getAttribute("aria-label") === words
  );
  assertEquals(found.length > 0, true, `a control says "${words}": ${reads()}`);
  await act(async () => {
    (found.at(-1) as HTMLElement).click();
    await Promise.resolve();
  });
};

/** The space's plugins as its page shows them, on answers of the test's own. */
function served(now: { shown: Shown; fails?: boolean; stays?: boolean }, org = false) {
  const calls: [string, unknown][] = [];
  const at: { item?: string } = {};
  const call = <R,>(action: string, input?: unknown): Promise<R> => {
    calls.push([action, input]);
    if (action === "plugin.list") return Promise.resolve({ manage: true, plugins: [listed] } as R);
    if (action === "plugin.get") return Promise.resolve(now.shown as R);
    if (now.fails) {
      return Promise.reject(Object.assign(new Error("It stopped."), { code: "invalid" }));
    }
    if (now.stays || action !== "plugin.install") return Promise.resolve({} as R);
    now.shown = shown({
      state: "installed",
      made: 5,
      start: "Paste a review.",
      answers: { id: "reader", name: "Reader" },
    });
    return Promise.resolve({} as R);
  };
  const items = {
    href: (id: string) => `?item=${id}`,
    open: (id: string) => void (at.item = id),
    back: () => {},
  };
  const drawn = (records: Install[] = []) => {
    const ctx = {
      call,
      hints: { in: "s1", ...(at.item ? { item: at.item } : {}) },
      db: { collection: () => ({ find: () => ({ value: records }) }) },
    } as unknown as ViewContext<ReactNode>;
    const drawing = org ? pluginsWeb.views!["plugins.org"]!({}, ctx) : view({ _id: "s1" }, ctx);
    return <ItemsOf value={items}>{drawing as ReactNode}</ItemsOf>;
  };
  return { calls, at, drawn };
}

test("installing one: its row, its screen, its dialog, and what it says once it's there", () =>
  page(async (render) => {
    const { calls, at, drawn } = served({ shown: shown() });
    await render(drawn());
    assertStringIncludes(reads(), "2 agents, 1 board, and 1 routine");
    await press("Open Reviews");
    assertEquals(at.item, "reviews");
    await render(drawn());
    await press("Install");
    // Before anything: what it brings, whom it reaches and what it charges.
    assertStringIncludes(reads(), "Install Reviews here?");
    assertStringIncludes(reads(), "Its agents may reach s.example.com.");
    assertStringIncludes(reads(), "A finished review$5.00 for each one");
    assertFalse(calls.some(([action]) => action === "plugin.install"));
    await press("Turn its routines on now");
    await press("Install");
    assertEquals(calls.find(([action]) => action === "plugin.install"), ["plugin.install", {
      plugin: "reviews",
      space: "s1",
      running: true,
    }]);
    assertStringIncludes(reads(), "Paste a review.");
    assertStringIncludes(reads(), "Ask Reader");
    assertFalse(reads().includes("Install Reviews here?"));
  }));

test("an install that stopped: its parts counted from the live record, why, and going on", () =>
  page(async (render) => {
    const now = { shown: shown({ state: "installing", problem: "No power." }), fails: true };
    const { calls, at, drawn } = served(now);
    at.item = "reviews";
    await render(drawn([stopped]));
    assertStringIncludes(reads(), "2 of 5 parts are here.");
    assertStringIncludes(reads(), "No power.");
    await press("Go on");
    assertStringIncludes(reads(), "It stopped.");
    now.fails = false;
    await press("Go on");
    assertEquals(calls.filter(([action]) => action === "plugin.install").length, 2);
    assertStringIncludes(reads(), "Ask Reader");
  }));

test("another version: what it asks past the last one, a yes by its number, and one of theirs taken", () =>
  page(async (render) => {
    const now = {
      shown: shown({
        state: "installed",
        made: 5,
        update: {
          version: "2.0.0",
          adds: [{ part: "agents/writer", kind: "agents", name: "Writer" }],
          changes: [],
          drops: [],
          keeps: [{ part: "agents/reader", kind: "agents", name: "Reader" }],
          asks: {
            tools: ["delete_card"],
            agents: [],
            integrations: [],
            events: [],
            starts: [],
            charges: [{
              now: { name: "done", title: "A finished review", price: 6, per: "once" },
              before: { name: "done", title: "A finished review", price: 5, per: "once" },
            }],
            usual: [],
          },
        },
      }),
    };
    const { calls, at, drawn } = served(now);
    at.item = "reviews";
    await render(drawn());
    await press("Update");
    assertStringIncludes(reads(), "Update Reviews to 2.0.0?");
    assertStringIncludes(reads(), "It uses delete_card");
    assertStringIncludes(
      reads(),
      "A finished review: $6.00 for each one. It was $5.00 for each one",
    );
    assertStringIncludes(reads(), "Stays as you have itReader (Agent)");
    assertFalse(calls.some(([action]) => action === "plugin.update"));
    const offers = [{
      part: "agents/reader",
      kind: "agents" as const,
      name: "Reader",
      differences: [{ what: "instructions", yours: "Mine.", theirs: "New." }],
    }];
    now.shown = shown({ state: "installed", made: 5, offers });
    await press("Update");
    assertEquals(calls.find(([action]) => action === "plugin.update")?.[1], {
      plugin: "reviews",
      space: "s1",
      confirm: "2.0.0",
    });
  }));

test("a part someone changed is taken with one press, and removing asks what of theirs to keep", () =>
  page(async (render) => {
    const theirs = { part: "agents/reader", kind: "agents" as const, name: "Reader" };
    const now = {
      shown: shown({
        state: "installed",
        made: 5,
        offers: [{
          ...theirs,
          differences: [{ what: "instructions", yours: "Mine.", theirs: "New." }],
        }],
        edited: [theirs],
      }),
      stays: true,
    };
    const { calls, at, drawn } = served(now);
    at.item = "reviews";
    await render(drawn());
    assertStringIncludes(reads(), "Mine.");
    assertStringIncludes(reads(), "New.");
    await press("Use the plugin's Reader");
    assertEquals(calls.find(([action]) => action === "plugin.update")?.[1], {
      plugin: "reviews",
      space: "s1",
      take: ["agents/reader"],
    });
    await press("Remove");
    assertStringIncludes(reads(), "Boards, cards, documents and chats stay.");
    await press("Keep Reader (Agent)");
    await press("Remove");
    assertEquals(calls.find(([action]) => action === "plugin.remove")?.[1], {
      plugin: "reviews",
      space: "s1",
      discard: ["agents/reader"],
    });
  }));

test("with no price, nothing reached and no routine, the dialog says only what there is", () =>
  page(async (render) => {
    const plain = shown({
      charges: [],
      adds: { ...shown().adds, routines: [] },
      reaches: { integrations: [], tools: [], agents: [] },
    });
    const { calls, at, drawn } = served({ shown: plain });
    at.item = "reviews";
    await render(drawn());
    await press("Install");
    assertStringIncludes(reads(), "Install Reviews here?");
    assertStringIncludes(reads(), "Nothing of its own.");
    assertFalse(reads().includes("Turn its routines on"));
    assertFalse(reads().includes("may reach"));
    await press("Install");
    assertEquals(calls.find(([action]) => action === "plugin.install")?.[1], {
      plugin: "reviews",
      space: "s1",
      running: false,
    });
  }));

test("the whole org's: installed from its page, and turned on and off by a space, each in its words", () =>
  page(async (render) => {
    const org = served({ shown: shown(), stays: true }, true);
    org.at.item = "reviews";
    await render(org.drawn());
    await press("Install");
    assertStringIncludes(reads(), "Install Reviews for the whole org?");
    assertStringIncludes(reads(), "It adds 2 agents and 1 integration, for every space");
    assertStringIncludes(reads(), "also gets 1 board and 1 routine of its own");
    assertFalse(reads().includes("Turn its routines on"), "they're made in each space");
    await press("Install");
    assertEquals(org.calls.find(([action]) => action === "plugin.install")?.[1], {
      plugin: "reviews",
      space: "*",
      running: false,
    });
    await render(null);

    const now = { shown: shown({ everywhere: true }), stays: true };
    const { calls, at, drawn } = served(now);
    at.item = "reviews";
    await render(drawn());
    await press("Turn on here");
    assertStringIncludes(reads(), "Turn Reviews on in this space?");
    assertStringIncludes(reads(), "It adds 1 board and 1 routine to this space.");
    assertStringIncludes(reads(), "A finished review$5.00 for each one");
    now.shown = shown({ everywhere: true, state: "installed", made: 5 });
    await press("Turn on here");
    assertEquals(calls.find(([action]) => action === "plugin.install")?.[1], {
      plugin: "reviews",
      space: "s1",
      running: false,
    });
    await press("Turn off here");
    assertStringIncludes(reads(), "Turn Reviews off in this space?");
    await press("Turn off here");
    assertEquals(calls.find(([action]) => action === "plugin.remove")?.[1], {
      plugin: "reviews",
      space: "s1",
      discard: [],
    });
  }));

/** A space just made, asking what it starts with. */
function starting(plugins: Listed[], one: Shown, manage = true) {
  const calls: [string, unknown][] = [];
  let done = 0;
  const call = <R,>(action: string, input?: unknown): Promise<R> => {
    calls.push([action, input]);
    return Promise.resolve(
      (action === "plugin.list" ? { manage, plugins } : action === "plugin.get" ? one : {}) as R,
    );
  };
  const ctx = { call, hints: { in: "s1", done: () => done++ } } as unknown as ViewContext<
    ReactNode
  >;
  const start = pluginsWeb.views!["plugins.start"]!;
  return { calls, times: () => done, node: start({ _id: "s1" }, ctx) as ReactNode };
}

test("a new space: started with a plugin, whose agent answers there, or with none in one press", () =>
  page(async (render) => {
    const { calls, times, node } = starting([
      listed,
      { ...listed, plugin: "crew", title: "Crew", state: "installed", everywhere: true },
    ], shown());
    await render(node);
    assertStringIncludes(reads(), "Start with a plugin");
    assertFalse(reads().includes("Crew"), "what the org has is there already");
    await press("Start with Reviews");
    // As anywhere: what it brings and charges, before anything.
    assertStringIncludes(reads(), "A finished review$5.00 for each one");
    await press("Cancel");
    await press("Start without one");
    assertEquals(times(), 1);
    assertFalse(calls.some(([action]) => action === "plugin.install"));
    await press("Start with Reviews");
    await press("Install");
    assertEquals(calls.at(-1), ["plugin.install", {
      plugin: "reviews",
      space: "s1",
      running: false,
      answers: true,
    }]);
    assertEquals(went, ["/space/s1?tab=plugins&item=reviews"], "its screen says what's first");
  }));

test("a new space isn't asked where there's nothing to start with, nor of who couldn't", () =>
  page(async (render) => {
    for (const [plugins, manage] of [[[], true], [[listed], false]] as const) {
      const { times, node } = starting([...plugins], shown(), manage);
      await render(node);
      assertEquals([reads().includes("Start with"), times()], [false, 1]);
      await render(null);
    }
  }));

test("the welcome says what the org started with, who came with it, and what else there is", () =>
  page(async (render) => {
    const welcome = pluginsWeb.views!["plugins.welcome"]!;
    const calls: string[] = [];
    const drawn = (value: Started) => {
      const ctx = {
        call: (action: string) => Promise.resolve(void calls.push(action)),
        hints: { in: "s1" },
        db: { collection: () => ({ query: () => ({ value }) }) },
      } as unknown as ViewContext<ReactNode>;
      return welcome({}, ctx) as ReactNode;
    };
    const plugin = {
      plugin: "crew",
      title: "Crew",
      description: "Leads and builds.",
      from: "Lee's studio",
      agents: [{ id: "zoe", name: "Zoe", description: "Ask Zoe." }],
    };
    await render(drawn({ plugins: [{ ...plugin, state: "installing" }], others: [] }));
    for (
      const words of ["Crew", "Leads and builds.", "By Lee's studio", "Ask Zoe.", "On its way"]
    ) {
      assertStringIncludes(reads(), words);
    }
    await render(drawn({
      plugins: [{ ...plugin, state: "installed", start: "Tell zoe." }],
      others: [{ plugin: "reviews", title: "Reviews" }],
    }));
    assertStringIncludes(reads(), "What to do firstTell zoe.");
    await press("Open Reviews");
    assertEquals([calls, went], [["chat.welcomed"], ["/space/s1?tab=plugins&item=reviews"]]);
    await render(drawn({ plugins: [], others: [] }));
    assertStringIncludes(reads(), "Nothing is installed yet.");
  }));

test("one from outside: brought by its address, its tools named, and that exact copy approved", async () => {
  const calls: [string, unknown][] = [];
  const at: { item?: string } = {};
  let imported = {
    import: "kit@s1",
    plugin: "kit",
    title: "Kit",
    space: "s1",
    where: "Launch",
    by: "person:bob",
    byName: "Bob",
    at: "2026-12-01T09:00:00Z",
    page: "https://github.com/acme/kit",
    state: "waiting",
    version: "1.0.0",
    approves: true,
    manage: true,
    tools: ["look"],
    waiting: {
      digest: "d1",
      version: "1.0.0",
      source: { from: "github", repo: "acme/kit", path: "", id: 1, commit: "c1", tree: "t" },
      page: "https://github.com/acme/kit",
      left: [],
      scripts: [],
      at: "2026-12-01T09:00:00Z",
      byName: "Bob",
      files: [{ path: "agents/mole.md", text: "Dig." }],
      agents: [{ key: "mole", name: "Mole" }],
      integrations: [{ name: "tickets", url: "https://t.example.com/mcp", tools: [] }],
      problems: [],
    },
  } as unknown as Imported;
  const answers: Record<string, () => unknown> = {
    "plugin.list": () => ({ manage: true, plugins: [listed] }),
    "plugin.imports": () => ({ on: true, approves: true, imports: at.item ? [] : [imported] }),
    "plugin.import": () => ({ import: "kit@s1", state: "waiting" }),
    "plugin.search": () => ({ servers: [{ name: "com.example/tickets", url: "https://t.dev" }] }),
    "plugin.imported": () => imported,
    "plugin.tools": () => ({
      tools: [{ name: "find", description: "Finds." }, { name: "drop", description: "Drops." }],
    }),
    "plugin.approve": () => {
      const { waiting, ...rest } = imported;
      const picks = { integrations: [], agents: [], times: 1 };
      imported = {
        ...rest,
        state: "approved",
        approved: { ...waiting!, picks, yesName: "Ana", yesAt: waiting!.at },
      };
    },
  };
  const call = (action: string, input?: unknown) => {
    calls.push([action, input]);
    return Promise.resolve(answers[action]());
  };
  const items = {
    href: (id: string) => `?item=${id}`,
    open: (id: string) => void (at.item = id),
    back: () => {},
  };
  const drawn = () => {
    const ctx = {
      call,
      hints: { in: "s1", ...(at.item ? { item: at.item } : {}) },
      db: { collection: () => ({ find: () => ({ value: [] }) }) },
    } as unknown as ViewContext<ReactNode>;
    return <ItemsOf value={items}>{view({ _id: "s1" }, ctx) as ReactNode}</ItemsOf>;
  };
  await page(async (render) => {
    await render(drawn());
    assertStringIncludes(reads(), "Brought by Bob to Launch");
    const box = document.querySelector<HTMLInputElement>('input[name="address"]')!;
    box.value = "tickets";
    await press("Go");
    assertEquals(calls.some(([action]) => action === "plugin.import"), false);
    await press("Bring com.example/tickets");
    assertEquals(calls.at(-1), ["plugin.import", { address: "com.example/tickets", space: "s1" }]);
    at.item = undefined;
    calls.length = 0;
    box.value = " acme/kit ";
    await press("Go");
    assertEquals(calls.find(([action]) => action === "plugin.import")![1], {
      address: "acme/kit",
      space: "s1",
    });
    assertEquals(at.item, "outside:kit@s1");
    await render(drawn());
    assertStringIncludes(reads(), "Dig.");
    await press("See its tools");
    assertStringIncludes(reads(), "Finds.");
    await press("find");
    await press("Approve");
    assertEquals(calls.find(([action]) => action === "plugin.approve")![1], {
      import: "kit@s1",
      digest: "d1",
      integrations: [{ name: "tickets", tools: ["find"] }],
      agents: [{ name: "mole", tools: [] }],
    });
    assertStringIncludes(reads(), "Approved by Ana.");
  });
});
