/**
 * Computers and Apps on each place's page, drawn from what the runtime reads, as someone: the
 * org's list every space's their reader is in, each row saying its space, and open one as its own
 * space's page does; a space's are its own; and what's added on the org's page goes in the space
 * picked for it.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { act } from "react";
import { createRuntime, defineFeature, type Doc, type Runtime } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { test } from "../../../testing/mod.ts";
import models from "../../models/mod.ts";
import { chat } from "../../chat/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { spacesWeb } from "../../spaces/web.ts";
import { all, at, click, control, settled, spoken } from "../../spaces/tests/page.tsx";
import { webShell } from "../../web-shell/mod.ts";
import { computers } from "../mod.ts";
import { computersWeb } from "../web.ts";

const AT = "2026-12-22T10:00:00.000Z";

const app = defineFeature({
  name: "app",
  resources: {
    computers: {
      previews: { domain: "preview.test", key: "k" },
      publish: { domains: "app.test" },
    },
  },
  actions: {
    put: {
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [on, doc] of docs) await ctx.as().db.collection(on).insertOne(doc);
      },
    },
  },
});

const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|person:${who}`, space, member: `person:${who}`, role },
];
const space = (_id: string, name: string, more = {}): [string, Doc] => [
  "space",
  { _id, name, kind: "shared", ...more },
];
const computer = (_id: string, name: string, owner: string, more = {}): [string, Doc] => [
  "computer",
  { _id, name, owner, secret: "", online: true, seen: AT, at: AT, info: { os: "linux" }, ...more },
];
const desk = (id: string, where: string, name: string, owner: string, more = {}): [
  string,
  Doc,
] => [
  "desk",
  {
    _id: id,
    in: where,
    computer: name.toLowerCase(),
    name,
    owner,
    online: true,
    seen: AT,
    folder: where.replace(/.*:/, ""),
    answers: "asker",
    default: true,
    at: AT,
    ...more,
  },
];
const served = (id: string, where: string, on: string, by: string): [string, Doc] => [
  "preview",
  {
    _id: id,
    space: where,
    computer: on,
    folder: where,
    who: `person:${by}`,
    port: 3000,
    by,
    visibility: "link",
    name: id,
    published: AT,
    at: AT,
  },
];

/** Own runs the org; Al manages Alpha; Bob writes in Alpha and has a computer of his own; Bea is in Beta. */
async function start(): Promise<Runtime> {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      identity,
      contacts,
      spaces,
      computers,
      webShell,
      spacesWeb,
      computersWeb,
      app,
    ],
  });
  await rt.call("put", {
    docs: [
      space("alpha", "Alpha"),
      space("beta", "Beta"),
      space("personal:bob", "Personal", { kind: "personal", owner: "bob" }),
      member("*", "own", "owner"),
      ...["al", "bob", "bea"].map((id) => member("*", id, "member")),
      member("alpha", "al", "manager"),
      member("alpha", "bob", "editor"),
      member("beta", "bea", "editor"),
      member("personal:bob", "bob", "manager"),
      computer("builder", "Builder", "al"),
      computer("render", "Render", "bea"),
      computer("laptop", "Laptop", "bob"),
      computer("tower", "Tower", "bob", { online: false }),
      desk("d1", "alpha", "Builder", "al"),
      desk("d2", "beta", "Render", "bea", { online: false }),
      desk("d3", "personal:bob", "Laptop", "bob"),
      desk("d4", "alpha", "Tower", "bob", { online: false, default: undefined }),
      served("shop", "alpha", "builder", "al"),
      served("docs", "beta", "render", "bea"),
      served("mine", "personal:bob", "laptop", "bob"),
    ],
  });
  return rt;
}

/** Each row, by its name: the space it says it's in. */
const rows = (row = ".desk", name = ".desk-name-text") =>
  [...document.querySelectorAll(row)].map((one) => [
    one.querySelector(name)?.textContent,
    one.querySelector(".seen-tag-who")?.textContent ?? "",
  ]);

test("the org's Computers and Apps: every space's their reader is in, each saying its space, none of a Personal one's", async () => {
  const rt = await start();
  try {
    await at(rt, "own", "/org?tab=computer", () => {
      assertEquals(rows().sort(), [["Builder", "Alpha"], ["Render", "Beta"], ["Tower", "Alpha"]]);
      assert(control("Add a computer"), "the way to add one");
    });
    await at(rt, "bea", "/org?tab=computer", () => {
      assertEquals(rows(), [["Render", "Beta"]]);
      assertFalse(/Alpha|Builder/.test(spoken()));
    });
    await at(rt, "own", "/org?tab=apps", () => {
      assertEquals(rows(".preview", ".preview-name").sort(), [["docs", "Beta"], ["shop", "Alpha"]]);
    });
    // In a space, its own, with nothing to say of where they are.
    await at(rt, "own", "/space/alpha?tab=computer", () => {
      assertEquals(rows(), [["Builder", ""], ["Tower", ""]]);
    });
    await at(rt, "own", "/space/alpha?tab=apps", () => {
      assertEquals(rows(".preview", ".preview-name"), [["shop", ""]]);
    });
  } finally {
    await rt.close();
  }
});

test("one opened on the org's page is its own space's, there for those in it alone", async () => {
  const rt = await start();
  try {
    await at(rt, "own", "/org?tab=computer&item=d2", () => {
      assertEquals(all(".desk").length, 0);
      assertStringIncludes(spoken(), "Render is offline");
      assertFalse(/Builder|Tower/.test(all(".space-computers").join()));
    });
    await at(rt, "own", "/org?tab=apps&item=shop", () => {
      assertStringIncludes(spoken(), "shop.app.test");
    });
    // One of a space they aren't in isn't there.
    await at(rt, "bea", "/org?tab=computer&item=d1", () => {
      assertStringIncludes(spoken(), "That computer isn't");
    });
  } finally {
    await rt.close();
  }
});

test("a person's own computers are in their Personal space: those elsewhere too", async () => {
  const rt = await start();
  try {
    await at(rt, "bob", "/space/personal:bob?tab=computer", async () => {
      assertEquals(rows(), [["Laptop", ""], ["Tower", ""]]);
      assertStringIncludes(spoken(), "In Alpha");
      await click("Laptop: more");
      for (const does of ["Rename…", "Share with another space…", "Move to another space…"]) {
        assert(control(does, "[role=menuitem]"), does);
      }
    });
  } finally {
    await rt.close();
  }
});

test("adding one on the org's page asks which space it's for, of those they may write in", async () => {
  const rt = await start();
  try {
    await at(rt, "bob", "/org?tab=computer", async () => {
      await click("Add a computer");
      // The question's options, not those of the page's own choice of a space.
      const options = [...document.querySelectorAll<HTMLElement>("[role=option]")]
        .filter((one) => !one.closest(".by-space"));
      const offered = options.map((one) => one.textContent).join(" ");
      assertStringIncludes(offered, "Alpha");
      assertStringIncludes(offered, "Personal");
      assertFalse(offered.includes("Beta"), offered);
      const alpha = options.find((one) => one.textContent?.includes("Alpha"))!;
      await act(() => alpha.click());
      await settled();
      assertEquals(
        [...document.querySelectorAll("dialog[open] .pairz-dialog-title")].map((t) =>
          t.textContent
        ),
        ["Add a computer to Alpha"],
      );
      // His that isn't there yet is offered too; the one that is, isn't.
      const yours = all("dialog[open] .add-yours-name");
      assertEquals(yours, ["Laptop"]);
    });
  } finally {
    await rt.close();
  }
});
