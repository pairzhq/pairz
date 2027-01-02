/**
 * What's made on the org's page says who sees it as it's made, the same for a channel, a skill and
 * a routine: in one step, for the spaces its maker says, of those they may make it in, and no other
 * space's name. What isn't theirs to show is refused, whoever asks.
 */
import { assert, assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import { act } from "react";
import { type Actor, createRuntime, defineFeature, type Doc } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { test } from "../../../testing/mod.ts";
import { chat } from "../../chat/mod.ts";
import { chatWeb } from "../../chat/web.ts";
import { chatChannels } from "../../chat-channels/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { identity } from "../../identity/mod.ts";
import models from "../../models/mod.ts";
import { routines } from "../../routines/mod.ts";
import { routinesWeb } from "../../routines/web.ts";
import { skills } from "../../skills/mod.ts";
import { skillsWeb } from "../../skills/web.ts";
import { webShell } from "../../web-shell/mod.ts";
import { spaces } from "../mod.ts";
import { spacesWeb } from "../web.ts";
import { all, at, click, control } from "./page.tsx";
import { placed } from "./placed.ts";

const person = (id: string): Actor => ({ kind: "person", id });

const app = defineFeature({
  name: "app",
  actions: {
    "test.put": {
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [c, d] of docs) await ctx.as().db.collection(c).insertOne(d);
      },
    },
    "test.all": {
      run: async (ctx, { on }: { on: string }) => await ctx.as().db.collection(on).find({}),
    },
  },
  resources: {
    agents: {
      lead: { instructions: "Lead.", model: "fake/echo", default: true },
      sums: { instructions: "Sums.", model: "fake/echo" },
    },
  },
});

/** Ana runs the org and is in none of its squads; Bob writes in Alpha, and manages nothing. */
async function start() {
  const rt = await createRuntime({
    store: memoryStore(),
    features: [
      models,
      identity,
      spaces,
      contacts,
      chat,
      skills,
      routines,
      webShell,
      spacesWeb,
      chatWeb,
      chatChannels,
      skillsWeb,
      routinesWeb,
      placed,
      app,
    ],
  });
  const member = (space: string, who: string, role: string): [string, Doc] => [
    "member",
    { _id: `${space}|${who}`, space, member: who, role },
  ];
  await rt.call("test.put", {
    docs: [
      ...["Alpha", "Beta", "Gamma"].map((name): [string, Doc] => [
        "space",
        { _id: name.toLowerCase(), name, kind: "shared" },
      ]),
      ["agent", { _id: "lead", name: "Lead", in: ["*"] }],
      ["agent", { _id: "sums", name: "Sums", in: ["beta"] }],
      member("*", "person:ana", "owner"),
      member("*", "person:bob", "member"),
      member("*", "person:al", "member"),
      member("alpha", "person:bob", "editor"),
      member("alpha", "person:al", "manager"),
      member("beta", "person:al", "manager"),
    ],
  });
  const made = async (on: string) =>
    (await rt.call<Doc[]>("test.all", { on })).filter((one) => !one.starter);
  return { rt, made };
}

/** The field a label is of. */
const field = (label: string) =>
  document.getElementById(
    [...document.querySelectorAll<HTMLLabelElement>("dialog[open] label")].find((one) =>
      one.textContent?.trim() === label
    )!
      .htmlFor,
  ) as HTMLTextAreaElement;
const type = (label: string, value: string) =>
  act(() => {
    const into = field(label);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(into), "value")!.set!.call(into, value);
    into.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
const choices = () => all(".seen-pick .pairz-checkbox, .seen-ticks .pairz-checkbox");

test("a channel for some spaces, or for all, in one step", async () => {
  const { rt, made } = await start();
  try {
    await at(rt, "ana", "/channels/*?add=1", async () => {
      await type("Name", "general");
      assertStringIncludes(all(".seen-change").join(), "Everyone in the org will see it");
      await click("Create");
    });
    await at(rt, "ana", "/channels/*?add=1", async () => {
      await type("Name", "launch");
      await click("Only these spaces", "input");
      assert((control("Create") as HTMLButtonElement).disabled);
      await click("Alpha", "input");
      await click("Beta", "input");
      await click("Create");
    });
    // Cancelled, the focus is back on what opened it.
    await at(rt, "ana", "/channels/*", async () => {
      const opener = control("Add a chat", "button")!;
      opener.focus();
      await click("Add a chat", "button");
      assert(document.activeElement !== opener);
      await click("Cancel");
      assert(document.activeElement === opener, "the focus is not back");
    });
    // The same name again opens that one.
    await at(rt, "ana", "/channels/*?add=1", async () => {
      await type("Name", "Launch");
      await click("Create");
    });
    assertEquals((await made("thread")).map((t) => [t.title, t.in]), [
      ["general", ["*"]],
      ["launch", ["alpha", "beta"]],
    ]);
    // Bob's are for the one space he may make them in, and he's told of no other.
    await at(rt, "bob", "/channels/*?add=1", async () => {
      assertFalse(document.body.innerHTML.match(/Beta|Gamma/));
      await type("Name", "design");
      await click("Create");
    });
    assertEquals((await made("thread")).at(-1)?.in, ["alpha"]);
  } finally {
    await rt.close();
  }
});

test("a skill is for whoever manages a space to write, for the spaces they say", async () => {
  const { rt, made } = await start();
  try {
    await at(rt, "bob", "/org?tab=skills", () => {
      assertEquals(control("New skill") ?? control("Write a skill"), undefined);
    });
    await at(rt, "al", "/org?tab=skills", async () => {
      await click("Write a skill");
      assertEquals(choices(), ["Alpha", "Beta"]);
      await type("Name", "web-review");
      await type("When it's for", "Before a page ships");
      await type("Instructions", "Look twice.");
      await click("Create skill");
      // Nobody yet: it's made for no one.
      assertEquals(await made("skill"), []);
      await click("Alpha", "input");
      await click("Beta", "input");
      await click("Create skill");
    });
    assertEquals((await made("skill")).map((s) => s.in), [["alpha", "beta"]]);
  } finally {
    await rt.close();
  }
});

test("a routine says where it runs first, and asks an agent all of them have", async () => {
  const { rt, made } = await start();
  const asks = () => all(".routine-agent");
  try {
    await at(rt, "al", "/org?tab=routines", async () => {
      await click("New routine");
      await click("Beta", "input");
      assertEquals(asks().length, 2);
      await type("What it asks", "What's late?");
      // In Alpha too, where Beta's own doesn't answer; what was written stays.
      await click("Alpha", "input");
      assertEquals(asks().length, 1);
      assertEquals(field("What it asks").value, "What's late?");
      await click("Create routine");
    });
    assertEquals((await made("routine")).map((r) => [r.in, r.agent]), [[
      ["alpha", "beta"],
      "lead",
    ]]);
  } finally {
    await rt.close();
  }
});

test("what isn't theirs to show is refused, by any Action", async () => {
  const { rt, made } = await start();
  const tries = [
    ["thread", "chat.open", { title: "x", channel: true }],
    ["skill", "skill.create", { name: "x", description: "x", instructions: "x" }],
    ["routine", "routine.create", {
      agent: "lead",
      text: "x",
      schedule: { kind: "hours", every: 1 },
    }],
  ] as const;
  try {
    for (const [on, action, input] of tries) {
      for (const list of [["beta"], ["alpha", "beta"], ["*"], [], ["nowhere"], ["alpha", "*"]]) {
        const why = await rt.call(action, { ...input, in: list }, { actor: person("bob") })
          .then(() => undefined, (e: Error) => e.message);
        assert(why, `${action} ${list}`);
        assertFalse(/Beta/.test(why));
      }
      assertEquals(await made(on), []);
    }
  } finally {
    await rt.close();
  }
});
