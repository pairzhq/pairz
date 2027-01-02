/**
 * Members, the one screen of the org and of each space, as each kind of person has it: who's
 * listed with their role and where they are, whom they may change in someone's sheet, what
 * changing does, who's waiting and invited, and the org's list by space.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { act } from "react";
import { type Actor, createRuntime, defineFeature, type Runtime } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { setWords } from "../../../hosts/web/words.ts";
import { test } from "../../../testing/mod.ts";
import { englishLeft, pseudoWords } from "../../../testing/words.ts";
import { chat } from "../../chat/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import models from "../../models/mod.ts";
import { webShell } from "../../web-shell/mod.ts";
import { spaces } from "../mod.ts";
import { spacesWeb } from "../web.ts";
import { all, at, click, control, settled, spoken } from "./page.tsx";

const person = (id: string): Actor => ({ kind: "person", id });

/**
 * Acme: Ana owns it, Max runs it with her, Bob manages Alpha, Cy works there and in HR (Max's),
 * Gus is Alpha's guest. North works in both spaces.
 */
async function acme(org: Record<string, unknown> | null = { kind: "team" }): Promise<Runtime> {
  const invites: { id: string; email: string; role: string; at: string }[] = [];
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      webShell,
      spacesWeb,
      defineFeature({
        name: "app",
        actions: {
          put: {
            run: async (ctx, { docs }: { docs: [string, { _id: string }][] }) => {
              for (const [on, doc] of docs) await ctx.db.collection(on).insertOne(doc);
            },
          },
        },
        resources: {
          ...(org ? { org: { id: "acme", name: "Acme", ...org } } : {}),
          directory: {
            invite: (one: { email: string; role: string }) => {
              invites.push({ id: one.email, at: "2026-12-01T00:00:00.000Z", ...one });
              return Promise.resolve();
            },
            invites: () => Promise.resolve([...invites]),
            cancel: (email: string) => {
              invites.splice(invites.findIndex((one) => one.email === email), 1);
              return Promise.resolve();
            },
            leave: () => Promise.resolve(),
          },
          agents: {
            north: { instructions: "Hi.", model: "fake/echo", name: "North", default: true },
          },
        },
      }),
    ],
  });
  for (
    const [id, name] of [["ana", "Ana"], ["max", "Max"], ["bob", "Bob"], ["cy", "Cy"], [
      "gus",
      "Gus",
    ]]
  ) {
    await rt.call("person.set", { person: id, name, email: `${id}@example.com` });
    const role = { ana: "owner", max: "admin", gus: "guest" }[id] ?? "member";
    await rt.call("org.join", { person: id, role });
    await rt.call("space.personal", {}, { actor: person(id) });
  }
  const seat = (space: string, key: string, role: string): [string, { _id: string }] => [
    "member",
    { _id: `${space}|${key}`, space, member: key, role } as { _id: string },
  ];
  const space = (_id: string, name: string): [string, { _id: string }] => [
    "space",
    { _id, name, kind: "shared", agent: "north" } as { _id: string },
  ];
  await rt.call("put", {
    docs: [
      space("alpha", "Alpha"),
      space("hr", "HR"),
      seat("alpha", "person:bob", "manager"),
      seat("alpha", "person:cy", "editor"),
      seat("alpha", "person:gus", "viewer"),
      seat("alpha", "agent:north", "editor"),
      seat("hr", "person:max", "manager"),
      seat("hr", "person:cy", "viewer"),
      seat("hr", "agent:north", "viewer"),
      ["request", { _id: "r1", space: "alpha", member: "person:max", at: "2026-12-01" } as {
        _id: string;
      }],
    ],
  });
  await rt.idle();
  return rt;
}

/** Each of them as listed: their name and what's said of them, and their role. */
const rows = () =>
  [...document.querySelectorAll(".member")].map((li) =>
    [".space-row-name", ".space-row-what", ".space-row-end"]
      .map((part) => li.querySelector(part)?.textContent ?? "").join(" | ")
  );
const titles = () => all("#space-tab h3");
const sheet = () => all("#space-tab .pairz-dialog-title")[0];
/** Where they are, in their sheet: each space, its role, and whether it's theirs to change. */
const seats = () =>
  [...document.querySelectorAll(".member-seat")].map((li) => {
    const role = li.querySelector("select");
    return `${li.querySelector(".member-seat-name")!.textContent}: ${
      role ? `[${role.value}]` : li.querySelector(".pairz-badge")?.textContent ?? ""
    }${li.querySelector(".pairz-icon-button") ? " x" : ""}`;
  });
const open = async (name: string) => {
  const row = [...document.querySelectorAll<HTMLElement>(".member-open")]
    .find((one) => one.textContent!.includes(name));
  assert(row, name);
  await act(() => row.click());
  await settled();
};
const pick = async (name: string, value: string) => {
  const select = control(name, "select") as HTMLSelectElement;
  assert(select, name);
  await act(() => {
    select.value = value;
    select.dispatchEvent(new globalThis.Event("change", { bubbles: true }));
  });
  await settled();
};
const type = async (name: string, value: string) => {
  const input = [...document.querySelectorAll("input")]
    .find((one) => one.placeholder === name || one.getAttribute("aria-label") === name)!;
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!;
  await act(() => {
    set.call(input, value);
    input.dispatchEvent(new globalThis.Event("input", { bubbles: true }));
  });
};

test("who runs the org has everyone once, and changes them in one sheet", async () => {
  const rt = await acme();
  try {
    await at(rt, "ana", "/org?tab=members", async () => {
      assertEquals(rows(), [
        "AnaYou | ana@example.com · In no space yet | Owner",
        "Bob | bob@example.com · In Alpha | Member",
        "Cy | cy@example.com · In Alpha, HR | Member",
        "Gus | gus@example.com · In Alpha | Guest",
        "Max | max@example.com · In HR | Admin",
        "North@north | In Alpha, HR | ",
      ]);
      assertEquals(titles(), ["Waiting to join 1", "Invite people", "People 5", "Agents 1"]);
      assertStringIncludes(all(".space-row-asking")[0], "MaxAlpha");
      await open("Cy");
      assertEquals([sheet(), all("#space-tab .member-sheet .pairz-dialog-description")[0]], [
        "Cy",
        "cy@example.com",
      ]);
      assertEquals(seats(), ["Alpha: [editor] x", "HR: [viewer] x"]);
      await pick("Cy's role in HR", "editor");
      assertEquals(seats(), ["Alpha: [editor] x", "HR: [editor] x"]);
      await click("Take Cy out of HR");
      assertEquals(seats(), ["Alpha: [editor] x"]);
      const role = document.querySelector<HTMLSelectElement>(".member-body > .pairz-field select")!;
      await act(() => {
        role.value = "finance";
        role.dispatchEvent(new globalThis.Event("change", { bubbles: true }));
      });
      await settled();
      assertEquals(rows()[2], "Cy | cy@example.com · In Alpha | Finance");
      await click("Done");
      // Out of the org: Alpha goes to who's asked, as only Bob managed it.
      await open("Bob");
      assertEquals(seats(), ["Alpha: Manager"]);
      await click("Remove from the org…");
      assertEquals(sheet(), "Remove Bob from Acme?");
      await click("Remove Bob");
      assertEquals(sheet(), undefined);
      assertEquals(all(".space-members > [role=status]"), [
        "Bob is out of Acme. A space only they managed went on: Alpha.",
      ]);
      assertFalse(rows().some((row) => row.startsWith("Bob")));
      // The last owner stays one, and says why.
      await open("Ana");
      assertEquals(all(".member-fixed"), ["Owner"]);
      assertStringIncludes(document.querySelector(".member-body")!.textContent!, "only owner");
      assertFalse(!!control("Remove from the org…"));
    });
    await at(rt, "ana", "/org?tab=members", async () => {
      await type("name@example.com", "zed@example.com");
      await click("Invite");
      assertStringIncludes(document.body.textContent!, "Invited zed@example.com to Acme.");
      assertEquals(all(".space-row-invited .space-row-name"), ["zed@example.comMember"]);
      await click("Take back the invitation to zed@example.com");
      assertEquals(all(".space-row-invited"), []);
    });
  } finally {
    await rt.close();
  }
});

test("the org's list by space: who's there, kept in the address", async () => {
  const rt = await acme();
  try {
    await at(rt, "ana", "/org?tab=members&space=hr", () => {
      assertEquals(rows(), [
        "Cy | cy@example.com · Also in Alpha | Viewer",
        "Max | max@example.com | Manager",
        "North@north | Also in Alpha | Viewer",
      ]);
      assertEquals(all(".by-space .pairz-picker-text"), ["HR"]);
      // Every tab keeps the space chosen; the choices leave nobody's Personal space unsaid.
      const tab = document.querySelector<HTMLElement>('[role=tab][href*="members"], .space-tabs a');
      assertStringIncludes(tab?.getAttribute("href") ?? "", "space=hr");
    });
    await at(rt, "bob", "/org?tab=members", () => {
      assertEquals(all(".by-space .pairz-picker-text"), ["All spaces"]);
      assertEquals(all(".by-space [role=option]").length, 3);
    });
    await at(rt, "ana", "/org", () => assertEquals(all(".by-space"), []));
  } finally {
    await rt.close();
  }
});

test("a space's manager changes who's in it, an admin of the org all but its owner", async () => {
  const rt = await acme();
  try {
    await at(rt, "bob", "/space/alpha?tab=members", async () => {
      assertEquals(rows(), [
        "BobYou |  | Manager",
        "Cy |  | Editor",
        "Gus | Guest | Viewer",
        "North@northDefault responder |  | Editor",
      ]);
      assertEquals(titles()[0], "Waiting to join 1");
      await open("Cy");
      // HR isn't his to see, nor what Cy is in the org to change.
      assertEquals(seats(), ["Alpha: [editor] x"]);
      assertEquals(all(".member-fixed"), ["Member"]);
      assertFalse(!!control("Remove from the org…"));
      await pick("Cy's role in Alpha", "manager");
      await click("Done");
      assertEquals(rows()[1], "Cy |  | Manager");
      // With another to manage it, he may leave.
      await open("Bob");
      assertEquals(seats(), ["Alpha: [manager] x"]);
      await click("Turn down");
      assertFalse(titles().some((title) => title.startsWith("Waiting")));
    });
    await at(rt, "max", "/org?tab=members", async () => {
      await open("Ana");
      assertEquals(all(".member-fixed"), ["Owner"]);
      await click("Done");
      await open("North");
      assertEquals(seats(), ["Alpha: [editor] x", "HR: [viewer] x"]);
      assertEquals(
        control("Edit North") ?? control("View North")?.getAttribute("href"),
        "/agent/north",
      );
    });
  } finally {
    await rt.close();
  }
});

test("a member and a guest see who's there, and change nobody", async () => {
  const rt = await acme();
  try {
    await at(rt, "cy", "/org?tab=members", async () => {
      assertEquals(rows().length, 6);
      assertEquals(titles(), ["People 5", "Agents 1"]);
      await open("Bob");
      assertEquals(seats(), ["Alpha: Manager"]);
      assertEquals(all(".member-body select, .member-body button"), []);
      await click("Done");
      // Themselves, they take out of a space.
      await open("Cy");
      assertEquals(seats(), ["Alpha: Editor x", "HR: Viewer x"]);
      await click("Leave HR");
      assertEquals(seats(), ["Alpha: Editor x"]);
    });
    await at(rt, "gus", "/space/alpha?tab=members", async () => {
      assertEquals(rows().map((row) => row.split(" | ")[0]), [
        "GusYou",
        "Bob",
        "Cy",
        "North@northDefault responder",
      ]);
      assertFalse(/HR|@example/.test(document.body.textContent!));
      await open("Cy");
      assertEquals(seats(), ["Alpha: Editor"]);
      assertEquals(all(".member-fixed"), []);
    });
  } finally {
    await rt.close();
  }
});

test("an app of one org: people join by a space, and nobody need have a role", async () => {
  const rt = await acme(null);
  try {
    await at(rt, "ana", "/org?tab=members", () => {
      assertStringIncludes(document.body.textContent!, "People join by being invited to a space");
      assertFalse(!!control("Invite"));
      assertEquals(rows().length, 6);
    });
  } finally {
    await rt.close();
  }
});

test("every word of it is the app's to change", async () => {
  const rt = await acme();
  setWords(pseudoWords());
  try {
    const left = () => assertEquals(englishLeft(spoken("#space-tab"), "spaces"), []);
    const first = async (selector: string) => {
      await act(() => document.querySelector<HTMLElement>(selector)!.click());
      await settled();
      left();
    };
    await at(rt, "ana", "/org?tab=members", async () => {
      left();
      for (const one of document.querySelectorAll<HTMLElement>(".member-open")) {
        await act(() => one.click());
        await settled();
        left();
      }
      await open("Bob");
      await first(".pairz-dialog-foot .pairz-button-ghost");
    });
    await at(rt, "bob", "/space/alpha?tab=members", left);
  } finally {
    setWords({});
    await rt.close();
  }
});
