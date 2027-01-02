/**
 * Seen by, on a page: what its label says to each reader (never the name of a space they can't
 * see), who gets a button, what its dialog offers them, what it says before it's saved, and what
 * saving does; and the same choices for something being made.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { act, type ReactNode, useState } from "react";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Runtime,
  type ViewContext,
} from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { test } from "../../../testing/mod.ts";
import { englishLeft, pseudoWords } from "../../../testing/words.ts";
import { setWords } from "../../../hosts/web/words.ts";
import { identity } from "../../identity/mod.ts";
import { webShell } from "../../web-shell/mod.ts";
import { SeenBy, SeenPick, SeenTag } from "../contract.web.ts";
import type { Seen } from "../contract.ts";
import { spaces } from "../mod.ts";
import { spacesWeb } from "../web.ts";
import { all, at, click, control, settled, spoken } from "./page.tsx";

type Thing = { _id: string; in: string[] };
const list = {
  schema: {
    type: "object" as const,
    properties: { in: { type: "array" as const, items: { type: "string" as const } } },
  },
};

const LISTS: Record<string, string[]> = {
  alpha: ["alpha"],
  both: ["alpha", "beta"],
  three: ["alpha", "beta", "hr"],
  org: ["*"],
  noHr: ["*", "-", "-hr"],
  open: ["*", "*guests"],
  some: ["*", "alpha"],
  own: ["personal:bob"],
};

function Made({ ctx }: { ctx: ViewContext<ReactNode> }) {
  const [picked, setPicked] = useState<Seen>();
  return (
    <>
      <SeenPick ctx={ctx} on="thing" onChange={setPicked} />
      <p className="picked">{JSON.stringify(picked ?? null)}</p>
    </>
  );
}

const app = defineFeature({
  name: "app",
  collections: { thing: list, gear: list },
  actions: {
    put: {
      run: async (ctx, { docs }: { docs: [string, { _id: string }][] }) => {
        for (const [on, doc] of docs) await ctx.db.collection(on).insertOne(doc);
      },
    },
  },
  resources: { shared: { thing: { list: true }, gear: { list: true, write: "manage" } } },
  views: {
    "app.things": (_, ctx) => {
      const things = ctx.db.collection<Thing>("thing").find({}, { sort: { _id: 1 } }).value ?? [];
      return (
        <ul>
          {things.map((t) => (
            <li key={t._id} id={t._id}>
              {t._id}: <SeenTag ctx={ctx} value={t.in} here={String(ctx.hints.in)} />
            </li>
          ))}
        </ul>
      );
    },
    "app.thing": (_, ctx) => {
      const { on, id, guests, about } = ctx.hints as Record<string, string>;
      const thing = ctx.db.collection<Thing>(on).findOne({ _id: id }).value;
      return thing
        ? (
          <SeenBy
            ctx={ctx}
            on={on}
            id={id}
            name="Plan"
            value={thing.in}
            {...(guests ? { guests: false } : {})}
            {...(about ? { about: () => Promise.resolve("12 messages") } : {})}
          />
        )
        : null;
    },
    "app.make": (_, ctx) => <Made ctx={ctx} />,
  },
});

const person = (id: string): Actor => ({ kind: "person", id });

/** Own runs the org; Al manages Alpha and writes in Beta; Bob writes in Alpha; Gus is its guest; Hal is in HR alone. */
async function start(): Promise<Runtime> {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [spaces, identity, webShell, spacesWeb, app],
  });
  const member = (space: string, who: string, role: string): [string, { _id: string }] => [
    "member",
    { _id: `${space}|person:${who}`, space, member: `person:${who}`, role } as { _id: string },
  ];
  const space = (_id: string, name: string, more = {}): [string, { _id: string }] => [
    "space",
    { _id, name, kind: "shared", ...more } as { _id: string },
  ];
  await rt.call("put", {
    docs: [
      space("alpha", "Alpha"),
      space("beta", "Beta"),
      space("hr", "HR"),
      space("personal:bob", "Personal", { kind: "personal", owner: "bob" }),
      member("*", "own", "owner"),
      ...["al", "bob", "hal"].map((id) => member("*", id, "member")),
      member("*", "gus", "guest"),
      member("alpha", "al", "manager"),
      member("beta", "al", "editor"),
      member("alpha", "bob", "editor"),
      member("alpha", "gus", "viewer"),
      member("hr", "hal", "manager"),
      member("personal:bob", "bob", "manager"),
      ...Object.entries(LISTS).flatMap(([_id, list]): [string, { _id: string }][] => [
        ["thing", { _id, in: list } as { _id: string }],
        ["gear", { _id, in: list } as { _id: string }],
      ]),
    ],
  });
  return rt;
}

/** What each row's label says, by its thing. */
const tags = () =>
  Object.fromEntries(
    [...document.querySelectorAll("li")].map((li) => [
      li.id,
      li.querySelector(".seen-tag-who")?.textContent ?? "",
    ]),
  );
const view = (kind: string, hints: Record<string, unknown>): [string, Record<string, unknown>] => [
  kind,
  hints,
];
const change = () => document.querySelector(".seen-change")?.textContent;
const disabled = (name: string) => (control(name, "input, button") as HTMLInputElement)?.disabled;

test("a row says who sees it, in names its reader may know", async () => {
  const rt = await start();
  try {
    await at(rt, "own", "/", () => {
      assertEquals(tags(), {
        alpha: "Alpha",
        both: "Alpha, Beta",
        three: "Alpha +2",
        org: "All spaces",
        noHr: "All but HR",
        open: "All spaces, guests too",
        some: "All spaces, and the guests of Alpha",
        own: "bob's Personal",
      });
    }, view("app.things", { in: "*" }));
    // In Alpha, what's Alpha's alone says nothing; and Bob, not in Beta nor HR, isn't told their names.
    await at(rt, "bob", "/", () => {
      assertEquals(tags(), {
        alpha: "",
        both: "Alpha, 1 more space",
        three: "Alpha, 2 more spaces",
        org: "All spaces",
        noHr: "All but 1 you can't see",
        open: "All spaces, guests too",
        some: "All spaces, and the guests of Alpha",
        own: "Personal",
      });
      assertFalse(/Beta|HR/.test(document.body.innerHTML));
    }, view("app.things", { in: "alpha" }));
    await at(rt, "gus", "/", () => {
      assertEquals(Object.keys(tags()), ["alpha", "both", "open", "some", "three"]);
      assertFalse(/Beta|HR/.test(document.body.innerHTML));
    }, view("app.things", { in: "alpha" }));
  } finally {
    await rt.close();
  }
});

test("who runs the org shows it to all spaces, less one, and hears how many will see it", async () => {
  const rt = await start();
  try {
    await at(rt, "own", "/", async () => {
      await click("Seen by Alpha. Change it");
      assertEquals(all(".pairz-dialog-title"), ["Who sees “Plan”"]);
      assertEquals(all(".seen-ticks .pairz-checkbox"), ["Alpha", "Beta", "HR"]);
      assert(disabled("Save"));
      await click("Beta", "input");
      assertEquals(change(), "Beta: 1 person will see it.");
      assertEquals(all(".pairz-notice"), ["They'll also see what's in it already: 12 messages."]);
      await click("All spaces, and new ones", "input");
      assertEquals(change(), "Everyone in the org will see it: 4 people, and whoever joins.");
      await click("HR", "input");
      assertEquals(change(), "3 people will see it, and whoever joins.");
      await click("Guests too", "input");
      assertEquals(change(), "3 people and 1 guest will see it, and whoever joins.");
      await click("Guests too", "input");
      await click("Guests of Alpha too", "input");
      await click("Save");
      assertEquals(all(".pairz-dialog-title"), []);
      assertEquals(all(".seen-by"), ["All but HR, and the guests of Alpha"]);
    }, view("app.thing", { on: "thing", id: "alpha", about: "1" }));
    // What can't be opened to guests says so.
    await at(rt, "own", "/", async () => {
      await click("Seen by All spaces. Change it");
      assert(disabled("Guests too"));
      assertStringIncludes(document.body.textContent!, "This stays with the org's own people.");
      await click("Only these spaces", "input");
      assertEquals(change(), "Pick at least one space.");
      assert(disabled("Save"));
    }, view("app.thing", { on: "thing", id: "org", guests: "no" }));
  } finally {
    await rt.close();
  }
});

test("someone shows it where they may, and says nothing for all spaces", async () => {
  const rt = await start();
  try {
    // Al writes in both: a document is theirs to show; an app, only where they manage.
    await at(rt, "al", "/", async () => {
      await click("Seen by Alpha and Beta. Change it");
      assert(disabled("All spaces, and new ones"));
      assertEquals(all(".seen-ticks .pairz-checkbox"), ["Alpha", "Beta"]);
      await click("Alpha", "input");
      assertEquals(change(), "Alpha won't see it any more.");
      await click("Save");
      assertEquals(all(".seen-by"), ["Beta"]);
    }, view("app.thing", { on: "thing", id: "both" }));
    await at(rt, "al", "/", async () => {
      await click("Seen by Alpha and Beta. Change it");
      assertEquals(all(".seen-ticks"), []);
      assertEquals(all(".seen-choices .pairz-checkbox"), [
        "BetaYou don't manage this space, so you can't change it here.",
        "Alpha",
      ]);
      await click("Take Alpha off");
      assertEquals(change(), "Alpha won't see it any more.");
      await click("Save");
      assertEquals(all(".seen-by, .seen-by-text").map((s) => s.replace("Seen by:", "")), ["Beta"]);
    }, view("app.thing", { on: "gear", id: "both" }));
    // Out of what all spaces see, too.
    await at(rt, "al", "/", async () => {
      await click("Seen by All spaces. Change it");
      await click("Take Alpha off");
      await click("Save");
      assertEquals(all(".seen-by-text"), ["Seen by:All but Alpha"]);
    }, view("app.thing", { on: "gear", id: "org" }));
    // Bob writes in Alpha alone: his own, he may keep to himself; what others see, he reads.
    await at(rt, "bob", "/", async () => {
      await click("Seen by Alpha. Change it");
      await click("Only you, in your Personal space", "input");
      assertEquals(change(), "Only you will see it. Alpha won't see it any more.");
    }, view("app.thing", { on: "thing", id: "alpha" }));
    for (
      const [who, on, id, said] of [
        ["bob", "gear", "alpha", "Alpha"],
        ["bob", "thing", "org", "All spaces"],
      ]
    ) {
      await at(rt, who, "/", () => {
        assertEquals(all("button"), []);
        assertEquals(all(".seen-by-text"), [`Seen by:${said}`]);
      }, view("app.thing", { on, id }));
    }
    // A guest in one space: nothing says there are others.
    await at(rt, "gus", "/", () => {
      assertEquals(all(".seen-by, .seen-by-text, .seen-tag"), []);
    }, view("app.thing", { on: "thing", id: "alpha" }));
  } finally {
    await rt.close();
  }
});

test("a refusal is said in the dialog, which stays open", async () => {
  const rt = await start();
  try {
    await at(rt, "al", "/", async () => {
      await click("Seen by Alpha. Change it");
      await click("Beta", "input");
      // Meanwhile, he only reads in Beta.
      await rt.call("member.set", {
        space: "beta",
        member: { kind: "person", id: "al" },
        role: "viewer",
      });
      await click("Save");
      assertEquals(all("[role=alert]"), [
        "You can only show it to spaces where you may do this, and it's in one where you can't.",
      ]);
      assertEquals(all(".pairz-dialog-title"), ["Who sees “Plan”"]);
    }, view("app.thing", { on: "thing", id: "alpha" }));
  } finally {
    await rt.close();
  }
});

test("making something starts from what's theirs to choose", async () => {
  const rt = await start();
  try {
    const picked = () => all(".picked")[0];
    await at(rt, "own", "/", async () => {
      assertEquals(picked(), '["*"]');
      await click("Only these spaces", "input");
      assertEquals(picked(), "null");
      await click("Beta", "input");
      assertEquals(picked(), '["beta"]');
    }, view("app.make", {}));
    await at(rt, "bob", "/", () => assertEquals(picked(), '["alpha"]'), view("app.make", {}));
    await at(rt, "al", "/", async () => {
      assertEquals(picked(), "null");
      await click("Alpha", "input");
      await click("Beta", "input");
      assertEquals(picked(), '["alpha","beta"]');
      assertEquals(change(), "Alpha and Beta: 3 people will see it, 1 of them a guest.");
    }, view("app.make", {}));
  } finally {
    await rt.close();
  }
});

test("how many would see it is asked only of what the asker reaches", async () => {
  const rt = await start();
  try {
    const count = (who: string, list: string[]) =>
      rt.call("seen.count", { in: list }, { actor: person(who) });
    assertEquals(await count("own", ["*"]), { people: 4, guests: 0 });
    assertEquals(await count("own", ["*", "*guests"]), { people: 5, guests: 1 });
    // Hal is in HR alone; who runs the org sees it all the same.
    assertEquals(await count("own", ["*", "-", "-hr"]), { people: 3, guests: 0 });
    assertEquals(await count("bob", ["alpha", "hr"]), { people: 3, guests: 1 });
    assertEquals(await count("gus", ["*", "*guests"]), { people: 0, guests: 0 });
  } finally {
    await rt.close();
  }
});

test("every word of it is the app's to change", async () => {
  const rt = await start();
  setWords(pseudoWords());
  try {
    const left = () => assertEquals(englishLeft(spoken(), "spaces"), []);
    await at(rt, "own", "/", left, view("app.things", { in: "*" }));
    await at(rt, "own", "/", async () => {
      await act(() => document.querySelector<HTMLElement>(".seen-by")!.click());
      await settled();
      left();
      await act(() => document.querySelector<HTMLElement>(".seen-how input")!.click());
      await settled();
      left();
    }, view("app.thing", { on: "thing", id: "alpha" }));
    await at(rt, "al", "/", async () => {
      await act(() => document.querySelector<HTMLElement>(".seen-by")!.click());
      await act(() => document.querySelector<HTMLElement>(".seen-leave button")!.click());
      await settled();
      left();
    }, view("app.thing", { on: "gear", id: "both" }));
  } finally {
    setWords({});
    await rt.close();
  }
});
