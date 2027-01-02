/**
 * The org's page, drawn in the app's own shell on what the runtime reads: who
 * runs the org has its overview first (every space, those they aren't in
 * marked, people's Personal ones and the archived apart, who's waiting to
 * join), then its tabs and its Settings; a member, what's theirs, and is told
 * of a tab that isn't; a guest has no page for it, nor a row; the sidebar has
 * the org first; an app of one org is its own org; and every address there was
 * opens its tab.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { Window } from "happy-dom";
import { act } from "react";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Resources,
  type Runtime,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { LazyView } from "../../../hosts/web/mod.ts";
import { session } from "../../../hosts/web/session.ts";
import { test } from "../../../testing/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import { usage } from "../../usage/mod.ts";
import { usageWeb } from "../../usage/web.ts";
import { restand } from "../../web-shell/contract.ts";
import { webShell } from "../../web-shell/mod.ts";
import { spaces } from "../mod.ts";
import { spacesWeb } from "../web.ts";

const person = (id: string): Actor => ({ kind: "person", id });

const start = (resources: Resources = {}) =>
  createRuntime({
    store: memoryStore(),
    features: [
      spaces,
      identity,
      contacts,
      usage,
      webShell,
      spacesWeb,
      usageWeb,
      defineFeature({
        name: "app",
        actions: {
          "extra.is": { allow: () => true, record: false, run: () => true },
          "app.put": {
            run: async (ctx, { on, doc }: { on: "member" | "request"; doc: { _id: string } }) => {
              await ctx.db.collection(on).insertOne(doc);
            },
          },
        },
        resources: {
          tabs: {
            notes: { title: "Notes", view: "app.notes", order: 20, for: "space" },
            billing: {
              title: "Billing",
              view: "app.billing",
              under: "settings",
              order: 40,
              for: "org",
              roles: ["owner", "admin"],
            },
            extra: {
              title: "Extra",
              view: "app.billing",
              under: "settings",
              order: 60,
              for: "org",
              when: "extra.is",
            },
          },
          overview: { notes: { view: "app.glance", order: 20 }, none: { view: "app.none" } },
          ...resources,
        },
        views: {
          "app.notes": () => <p>The notes</p>,
          "app.billing": (_, ctx) => <p>Billing for {JSON.stringify(ctx.hints.role)}</p>,
          "app.glance": () => <p className="a-glance">Three notes</p>,
          "app.none": () => null,
        },
      }),
    ],
  });

/** Acme, one of an app's many orgs: Ana owns it, Bob is in it and runs Plans, Cleo is its guest. */
async function acme() {
  const rt = await start({ org: { id: "acme", name: "Acme", kind: "team" } });
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob" });
  await rt.call("org.join", { person: "cleo", role: "guest" });
  for (const id of ["ana", "bob", "cleo"]) {
    await rt.call("space.personal", {}, { actor: person(id) });
  }
  const make = async (name: string, by: string) =>
    (await rt.call<{ space: string }>("space.create", { name }, { actor: person(by) })).space;
  const [plans, launch, old] = [
    await make("Plans", "bob"),
    await make("Launch", "ana"),
    await make("Old", "bob"),
  ];
  await rt.call("space.archive", { space: old, archived: true }, { actor: person("bob") });
  const put = (on: string, doc: Record<string, unknown>) => rt.call("app.put", { on, doc });
  const cleo = { space: launch, member: "person:cleo", role: "viewer" };
  await put("member", { _id: `${launch}|person:cleo`, ...cleo });
  await put("request", { _id: "r1", space: plans, member: "person:ana", at: "2026-11-01" });
  return { rt, plans, launch, old };
}

/** An address open in the app (or one View there, with its hints), as someone, until `run` is done with it. */
async function at(
  rt: Runtime,
  who: string,
  address: string,
  run: () => void | Promise<void>,
  [kind, hints]: [string, Record<string, unknown>] = ["web.shell", {}],
) {
  const url = new URL(address, "https://app.test");
  const window = new Window({ url: url.href });
  Object.assign(window.HTMLElement.prototype, { showPopover() {}, hidePopover() {} });
  const globals = {
    window,
    document: window.document,
    location: window.location,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const before = Object.getOwnPropertyDescriptors(globalThis);
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
  }
  const actor = person(who);
  session.viewer = { name: who, kind: "person" };
  session.client = {
    observe: (kind: string, item: unknown, options: Record<string, unknown>) =>
      rt.observe(kind, item, { ...options, actor }),
  } as unknown as typeof session.client;
  // The page asks where its person stands once: this is a page of its own.
  await restand((action, input) => rt.call(action, input, { actor }) as never);
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(document.body.appendChild(document.createElement("main")));
  const where = { path: url.pathname, query: Object.fromEntries(url.searchParams) };
  try {
    await act(() => root.render(<LazyView kind={kind} item={where} hints={hints} />));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    for (let i = 0; i < 100 && document.querySelector("[aria-busy=true], .pairz-loading"); i++) {
      await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    }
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

/** What an element says, but its faces' letters. */
const said = (element: Element) => {
  const copy = element.cloneNode(true) as Element;
  for (const face of copy.querySelectorAll(".pairz-avatar")) face.remove();
  return copy.textContent?.trim() ?? "";
};
const all = (selector: string) => [...document.querySelectorAll(selector)].map(said);
/** The page's tabs; and the sections of the one open, in its menu. */
const tabs = () => all(".space-tabs [role=tab]");
const sections = () => all(".space-sections-menu .pairz-nav-label");
const open = () => document.querySelector("#space-tab")?.getAttribute("data-tab");
const heading = () => document.querySelector("h1")?.textContent;
/** The sidebar's places, in order, with where each goes. */
const rows = () =>
  [...document.querySelectorAll(".spaces > li a")].map((a) =>
    `${said(a)} ${a.getAttribute("href")}`
  );
/** The overview's spaces: each its name, whether the person isn't in it, its counts, who waits. */
const listed = () => all(".overview-space");
/** The rail's places: how each is named, and whether it's the one open. */
const faces = () =>
  [...document.querySelectorAll(".spaces-rail a")].map((a) => {
    const current = a.getAttribute("aria-current");
    return `${a.getAttribute("aria-label")}${current ? ` [${current}]` : ""}`;
  });
const RAIL: [string, Record<string, unknown>] = ["spaces.rail", { path: "/org" }];
const press = async (words: string) => {
  const button = [...document.querySelectorAll<HTMLElement>("[role=tab]")]
    .find((b) => b.textContent?.startsWith(words));
  assert(button, words);
  await act(() => button.click());
};

test("who runs the org opens it on its overview, with every space in it", async () => {
  const { rt, plans, launch } = await acme();
  try {
    await at(rt, "ana", "/org", async () => {
      assertEquals(heading(), "Acme");
      assertEquals(all(".pairz-page-badges .pairz-badge"), ["Team org", "Owner"]);
      assertEquals(tabs(), ["Overview", "Members", "Settings"]);
      assertEquals(open(), "overview");
      // Hers, then one she reaches by running the org, where someone waits to join.
      assertEquals(listed(), ["Launch2 people", "Plans1 personYou're not in it1 waiting to join"]);
      assertEquals(
        [...document.querySelectorAll(".overview-space a")].map((a) => a.getAttribute("href")),
        [`/space/${launch}`, `/space/${plans}`, `/space/${plans}?tab=members`],
      );
      // People's Personal spaces and the archived ones are apart; hers is the sidebar's.
      await press("People's Personal");
      assertEquals(listed().map((s) => s.split("'")[0]), ["bob", "cleo"]);
      await press("Archived");
      assertEquals(listed(), ["Old1 personYou're not in it"]);
      // What front ends show at a glance, nothing where there's nothing.
      assertStringIncludes(document.querySelector(".glance")!.textContent!, "People3");
      assertEquals(all(".a-glance"), ["Three notes"]);
      assert(all("button").includes("New space"));
      // The org is the sidebar's first place, and the one open; spaces she isn't in are the overview's.
      assertEquals(rows(), ["Acme /org", rows()[1], `Launch /space/${launch}`]);
      assertEquals(
        document.querySelector('.spaces [aria-current="page"]')?.getAttribute("href"),
        "/org",
      );
    });
    // On the rail, the sidebar folded: the same places, each a face.
    await at(rt, "ana", "/org", () => {
      assertEquals(faces(), ["Acme [page]", "Personal", "Launch"]);
    }, RAIL);
    // In one she isn't in, it's in the sidebar while she's there.
    await at(rt, "ana", `/space/${plans}`, () => {
      assertEquals(heading(), "Plans");
      assertEquals(rows().at(-1), `Plans /space/${plans}`);
      assertEquals(tabs(), ["Notes", "Members1", "Settings"]);
    });
  } finally {
    await rt.close();
  }
});

test("the org's Settings gather what's set for it; every address there was opens its own", async () => {
  const { rt, launch } = await acme();
  try {
    for (
      const [address, tab, shown] of [
        ["/org?tab=settings", "about", "Rename"],
        ["/org?tab=about", "about", ""],
        ["/org?tab=billing", "billing", 'Billing for "owner"'],
        ["/org?tab=extra", "extra", 'Billing for "owner"'],
        ["/org?tab=usage", "usage", ""],
        ["/org?tab=members", "members", "Invite people"],
        ["/org?tab=gone", "overview", ""],
        // One that's only a space's.
        ["/org?tab=notes", "overview", ""],
        [`/space/${launch}?tab=members`, "members", "Invite people"],
        [`/space/${launch}?tab=settings`, "general", "Archive"],
        [`/space/${launch}?tab=settings&open=1`, "general", "Archive"],
        [`/space/${launch}?tab=notes`, "notes", "The notes"],
      ]
    ) {
      await at(rt, "ana", address, () => {
        assertEquals(open(), tab, address);
        if (shown && shown !== "Rename") {
          assertStringIncludes(document.querySelector("#space-tab")!.textContent!, shown);
        }
        assertEquals(all(".space-held"), [], address);
        // A phone lists a tab's sections until the address chooses one.
        const picked = document.querySelector(".space-sections-side")?.getAttribute("data-picked");
        if (picked) assertEquals(picked, String(!address.endsWith("=settings")), address);
      });
    }
    await at(rt, "ana", "/org?tab=settings", () => {
      assertEquals(sections(), ["About", "Billing", "Usage", "Extra"]);
      const menu = [...document.querySelectorAll(".space-sections-menu a")];
      assertEquals(menu.map((a) => a.getAttribute("href")), [
        "/org?tab=about",
        "/org?tab=billing",
        "/org?tab=usage",
        "/org?tab=extra",
      ]);
      assertEquals(menu[0].getAttribute("aria-current"), "page");
      // Every control says what it is, and the page's tabs and menu come before what they show.
      for (
        const control of document.querySelectorAll(
          ".space-page a, .space-page button, .space-page input",
        )
      ) {
        const label = control.getAttribute("aria-label") ?? control.textContent;
        assert(label?.trim() || control.id, control.outerHTML);
      }
    });
  } finally {
    await rt.close();
  }
});

test("a member has the spaces they're in, and is told of a tab that isn't theirs", async () => {
  const { rt, plans } = await acme();
  try {
    await at(rt, "bob", "/org", () => {
      assertEquals(tabs(), ["Overview", "Members", "Settings"]);
      assertEquals(listed(), ["Plans1 person1 waiting to join"]);
      assertEquals(all(".overview-kinds [role=tab]"), ["In use", "Archived1"]);
      assertEquals(rows().slice(0, 3), ["Acme /org", rows()[1], `Plans /space/${plans}`]);
    });
    await at(rt, "bob", "/org?tab=billing", () => {
      assertEquals(all(".space-held"), [
        "Billing is for this org's owners and admins. Ask one of them if you need something changed there.",
      ]);
      assertFalse(document.body.textContent!.includes("Billing for"));
      assertEquals(open(), "overview");
    });
    await at(rt, "bob", "/org?tab=settings", () => {
      assertEquals(sections(), ["About", "Usage", "Extra"]);
    });
  } finally {
    await rt.close();
  }
});

test("a guest has no page for the org, nor a row in the sidebar", async () => {
  const { rt, launch } = await acme();
  try {
    for (const address of ["/org", "/org?tab=billing", "/org?tab=members"]) {
      await at(rt, "cleo", address, () => {
        assertEquals(heading(), "You work here as a guest");
        assertEquals([tabs(), listed()], [[], []]);
        assertEquals(rows().slice(1), [`Launch /space/${launch}`]);
        assertFalse(rows().some((r) => r.endsWith("/org")));
        assertFalse(document.body.textContent!.includes("Acme"));
        assertFalse(all("button").includes("New space"));
      });
    }
    await at(rt, "cleo", "/", () => assertEquals(faces(), ["Personal", "Launch"]), RAIL);
  } finally {
    await rt.close();
  }
});

test("an app of one org is its own org, for whoever signs in to it", async () => {
  const rt = await start({ orgPeople: { ana: "owner" } });
  try {
    await rt.call("person.set", { person: "ana", name: "Ana" });
    await rt.call("person.set", { person: "dan", name: "Dan" });
    await rt.idle();
    await rt.call("space.create", { name: "Plans" }, { actor: person("dan") });
    // Dan has no role in it: nobody need have one there.
    await at(rt, "dan", "/org", () => {
      assertEquals(heading(), "Pairz");
      assertEquals(tabs(), ["Overview", "Settings"]);
      assertEquals(listed(), ["Plans1 person"]);
      assertEquals(rows()[0], "Pairz /org");
      assertEquals(all(".pairz-page-badges .pairz-badge"), []);
    });
    await at(rt, "dan", "/org?tab=about", () => {
      const words = document.querySelector("#space-tab")!.textContent!;
      assertStringIncludes(words, "This app serves one organization");
      assertFalse(words.includes("Your role"));
    });
    await at(rt, "ana", "/org?tab=members", () => {
      assertEquals(tabs(), ["Overview", "Members", "Settings"]);
      const words = document.querySelector("#space-tab")!.textContent!;
      assertStringIncludes(words, "People join by being invited to a space");
      assertFalse(words.includes("Invite people"));
    });
  } finally {
    await rt.close();
  }
});
