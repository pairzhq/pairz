/**
 * Channels several spaces see, as each person meets them on the web: under
 * the org and under each space in the sidebar, who sees what's written there
 * in the header and where they type, a guest who only reads, and who sees it
 * changed from its details, saying first what they'd see.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Doc } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import models, { type LlmAdapter } from "../../models/mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { spacesWeb } from "../../spaces/web.ts";
import { webShell } from "../../web-shell/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { all, at, click, said, settled } from "../../spaces/tests/page.tsx";
import { test } from "../../../testing/mod.ts";
import { chat } from "../mod.ts";
import { chatWeb } from "../web.ts";

const own: Actor = { kind: "person", id: "own" };

const quiet: LlmAdapter = {
  async *generate() {
    yield { type: "text", text: "ok" };
  },
};

const app = defineFeature({
  name: "app",
  adapters: { llm: { s: quiet } },
  actions: {
    "test.put": {
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) await ctx.as().db.collection(c).insertOne(d);
      },
    },
  },
  resources: {
    provider: { s: { adapter: "s" } },
    agents: { lead: { instructions: "Lead.", model: "s/x", default: true } },
  },
});

const member = (space: string, who: string, role: string): [string, Doc] => [
  "member",
  { _id: `${space}|${who}`, space, member: who, role },
];

/** Own runs the org; Al writes in Alpha, and Gus is its guest; a channel for each list of its spaces. */
async function start(here = ["alpha", "beta"]) {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [models, identity, spaces, contacts, chat, webShell, spacesWeb, chatWeb, app],
  });
  await rt.call("test.put", {
    docs: [
      ...here.map((id): [string, Doc] => [
        "space",
        { _id: id, name: id[0].toUpperCase() + id.slice(1), kind: "shared" },
      ]),
      member("*", "person:own", "owner"),
      member("*", "person:al", "member"),
      member("*", "person:gus", "guest"),
      member("alpha", "person:al", "editor"),
      member("alpha", "person:gus", "editor"),
    ],
  });
  for (
    const [title, list] of Object.entries({
      general: ["*"],
      notices: ["*", "*guests"],
      launch: ["alpha", "beta"],
      design: ["alpha"],
    }).filter(([, list]) => list.every((id) => id.startsWith("*") || here.includes(id)))
  ) {
    await rt.call("chat.open", {
      thread: title,
      in: list[0],
      title,
      channel: true,
    }, { actor: own });
    if (list.length > 1) {
      await rt.call("seen.set", { on: "thread", id: title, in: list }, { actor: own });
    }
    await rt.call("chat.send", { thread: title, text: `Welcome to ${title}` }, { actor: own });
  }
  await rt.idle();
  return rt;
}

/** What the sidebar lists under each place, by its name. */
const under = () =>
  Object.fromEntries(
    [...document.querySelectorAll(".spaces-item")].map((row) => [
      said(row.querySelector(".spaces-row .pairz-nav-label")!),
      [...row.querySelectorAll('.spaces-under a[href^="/thread/"] .pairz-nav-label')].map(said)
        .sort(),
    ]),
  );

/** What a page needs of a browser that the one tests draw in hasn't. */
function browser<T>(run: () => Promise<T>): Promise<T> {
  const page = globalThis as Record<string, unknown>;
  const had = page.ResizeObserver;
  page.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  return run().finally(() => had ? page.ResizeObserver = had : delete page.ResizeObserver);
}

test("a channel all spaces see: under the org, and what's written there says who reads it", async () => {
  const rt = await start();
  try {
    await browser(async () => {
      await at(rt, "al", "/thread/general?in=*", () => {
        assertEquals(under().Pairz, ["general", "notices"]);
        assertEquals(said(document.querySelector(".chat-seen .seen-tag-who")!), "All spaces");
        assertStringIncludes(
          document.querySelector(".chat-composer")!.textContent!,
          "Everyone in the org sees what you write here",
        );
      });
      // One several see is under each, and says which; one of Alpha alone says nothing new.
      await at(rt, "al", "/thread/launch?in=alpha", () => {
        assertEquals(under().Alpha, ["design", "launch"]);
        assertStringIncludes(said(document.querySelector(".chat-seen")!), "Alpha, 1 more space");
      });
      await at(rt, "al", "/thread/design?in=alpha", () => {
        assertEquals(document.querySelector(".chat-seen"), null);
        assert(!document.querySelector(".chat-composer")!.textContent!.includes("everyone there"));
      });
      // A guest has no row for the org: what's open to them is under their space, to read.
      await at(rt, "gus", "/thread/notices?in=alpha", () => {
        assertEquals(under(), { Alpha: ["design", "launch", "notices"] });
        assertEquals(all(".chat-only-read"), ["You can read here, and not write."]);
        assertEquals(document.querySelector(".chat-composer textarea"), null);
        // Nothing there offers what they'd be refused: changing it, or answering in a thread.
        assertEquals(all(".chat-head [role=menuitem]"), ["Details", "New chat"]);
        assertEquals(document.querySelector('[aria-label="Reply in thread"]'), null);
      });
    });
  } finally {
    await rt.close();
  }
});

test("with one space, the org is a place over it all the same: its channels are its own", async () => {
  const rt = await start(["alpha"]);
  try {
    await browser(async () => {
      await at(rt, "al", "/thread/design?in=alpha", () => {
        assertEquals([under().Pairz, under().Alpha], [["general", "notices"], ["design"]]);
        assertEquals(document.querySelector(".chat-seen"), null);
      });
      await at(rt, "al", "/thread/general?in=*", () => {
        assertEquals(said(document.querySelector(".chat-seen .seen-tag-who")!), "All spaces");
      });
      // Its guest has no row for the org: what's marked for them is in their space.
      await at(rt, "gus", "/thread/design?in=alpha", () => {
        assertEquals(under(), { Alpha: ["design", "notices"] });
        assertEquals(all(".chat-seen, .seen-tag, .seen-by, .seen-by-text"), []);
      });
    });
  } finally {
    await rt.close();
  }
});

test("its details say who sees it; shown to more, they first say what those would see", async () => {
  const rt = await start();
  try {
    await browser(async () => {
      await at(rt, "own", "/thread/design?in=alpha", async () => {
        await click("Details", "[role=menuitem]");
        assertStringIncludes(document.querySelector(".chat-details")!.textContent!, "Seen byAlpha");
        await click("Seen by Alpha. Change it");
        await click("All spaces, and new ones", "input");
        await settled();
        const dialog = document.querySelector(".seen-dialog")!;
        assertStringIncludes(dialog.textContent!, "already: 2 messages");
        await click("Save", ".seen-dialog button");
        await rt.idle();
        await settled();
        assertStringIncludes(
          document.querySelector(".chat-details")!.textContent!,
          "Seen byAll spaces",
        );
        assertEquals(said(document.querySelector(".chat-seen .seen-tag-who")!), "All spaces");
      });
    });
  } finally {
    await rt.close();
  }
});
