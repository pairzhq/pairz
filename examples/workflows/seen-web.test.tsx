/**
 * A workflow several spaces see, as each of them opens it in the app (drawn on what the runtime
 * reads, as someone): a space's board with its own cards, the org's with all its reader sees and
 * whose each is, a new card that says who it's for, Setup for who may and who only reads, cards
 * that point to others, and the org's Workflows tab. What someone can't see is nowhere on a page.
 */
import assert from "node:assert/strict";
import { act } from "react";
import { test } from "../../testing/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { routines } from "../../features/routines/mod.ts";
import { routinesWeb } from "../../features/routines/web.ts";
import { spacesWeb } from "../../features/spaces/web.ts";
import { webShell } from "../../features/web-shell/mod.ts";
import { all, at, click, control, said, settled } from "../../features/spaces/tests/page.tsx";
import { columnActions } from "../../packages/work/mod.ts";
import { columnActionsWeb, workflowsWeb } from "../../packages/work/web.tsx";
import type { Card, Workflow } from "../../packages/work/features/workflows/contract.ts";
import { org } from "../../packages/work/tests/workflows/start.ts";

/** The workflow of `org`, with a card of Alpha's, one of Beta's, and one of both that links them. */
async function made() {
  const it = await org(memoryStore, undefined, [
    routines,
    columnActions,
    webShell,
    spacesWeb,
    routinesWeb,
    workflowsWeb,
    columnActionsWeb,
  ]);
  const [{ fields = [] }] = await it.all<Workflow>("ana", "workflow");
  const [epic, needs] = fields.map((f) => f.id);
  const secret = await it.card("bea", "Beta's secret", { in: ["beta"] });
  const site = await it.card("bob", "New site", { in: ["alpha"] });
  const both = await it.card("dee", "Launch day", {
    in: ["alpha", "beta"],
    fields: { [epic]: secret },
  });
  await it.card("bea", "Beta's other", { in: ["beta"], fields: { [epic]: both } });
  await it.card("bob", "Home page", { in: ["alpha"], fields: { [epic]: both, [needs]: [site] } });
  return { ...it, epic, needs, secret, site, both };
}

const tiles = () => all(".board-card-title").sort();
const page = () => document.querySelector("main")!.textContent!;
/** Opens what a control opens: nothing here shows a popover by itself. */
async function open(name: string) {
  const button = control(name, "button")!;
  const box = document.getElementById(button.getAttribute("aria-controls")!)!;
  await act(() => {
    box.dispatchEvent(Object.assign(new window.Event("toggle"), { newState: "open" }));
  });
  await settled();
  return box;
}
const type = (element: HTMLElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!.set!.call(
      element,
      value,
    );
    const event = element.tagName === "SELECT" ? "change" : "input";
    element.dispatchEvent(new window.Event(event, { bubbles: true }));
  });

test("each space's board has its own cards, and the org's all of them, each saying whose it is", async () => {
  const { rt, workflow } = await made();
  const path = `/workflow/${workflow}`;
  try {
    await at(rt, "bob", `${path}?in=alpha`, () => {
      assert.deepEqual(tiles(), ["Home page", "Launch day", "New site"]);
      // What's Beta's is a card he can't see, wherever it would show; and Beta, one more space.
      assert.doesNotMatch(page(), /Beta's|beta/);
      assert.match(page(), /A card you can't see/);
      assert.match(page(), /alpha, 1 more space/);
      assert.ok(control("New card"));
    });
    await at(rt, "bea", `${path}?in=beta`, () => {
      assert.deepEqual(tiles(), ["Beta's other", "Beta's secret", "Launch day"]);
    });
    await at(rt, "vic", `${path}?in=alpha`, () => {
      assert.deepEqual(tiles(), ["Home page", "Launch day", "New site"]);
      assert.equal(control("New card"), undefined);
    });
    // The org's: all she sees, by space too.
    await at(rt, "ana", path, async () => {
      assert.equal(tiles().length, 5);
      assert.deepEqual(
        all("[data-card] .seen-tag-who").sort(),
        ["alpha", "alpha", "alpha, beta", "beta", "beta"],
      );
      await click("beta3", ".board-option");
      assert.deepEqual(tiles(), ["Beta's other", "Beta's secret", "Launch day"]);
    });
    // Wherever she last worked: only an address that names a space shows that one's.
    await at(rt, "ana", path, () => assert.equal(tiles().length, 5), undefined, "alpha");
    // Nobody's space is on its list: no workflow here.
    await at(rt, "nia", path, () => assert.match(page(), /No workflow here/));
  } finally {
    await rt.close();
  }
});

test("a card made on the org's page says who it's for; in a space, it's the space's", async () => {
  const { rt, workflow, all: list } = await made();
  const last = async () => (await list<Card>("ana")).find((c) => c.title === "Made here")?.own;
  try {
    await at(rt, "dee", `/workflow/${workflow}`, async () => {
      await click("New card");
      await type(control("The card's title", "textarea")!, "Made here");
      await click("Create card");
      assert.match(page(), /Say which space it's for\./);
      assert.equal(await last(), undefined);
      // She writes in Alpha and Beta, not in Management: it can't be for every space.
      assert.deepEqual(
        [...document.querySelectorAll('[aria-label="For"] .board-option')].map(said),
        ["alpha", "beta"],
      );
      await click("beta", '[aria-label="For"] .board-option');
      await click("Create card");
      assert.deepEqual(await last(), ["beta"]);
    });
    await rt.call("card.delete", {
      card: (await list<Card>("ana")).find((c) => c.title === "Made here")!._id,
    }, { actor: { kind: "person", id: "ana" } });
    await at(rt, "bob", `/workflow/${workflow}?in=alpha`, async () => {
      await click("New card");
      await type(control("The card's title", "textarea")!, "Made here");
      await click("Create card");
      assert.deepEqual(await last(), ["alpha"]);
    });
  } finally {
    await rt.close();
  }
});

test("Setup is one page: columns, their stages and actions, fields, who sees it, deleting", async () => {
  const { rt, workflow, all: list } = await made();
  const now = async () => (await list<Workflow>("ana", "workflow"))[0];
  try {
    await at(rt, "ana", `/workflow/${workflow}?setup=`, async () => {
      assert.deepEqual(all(".board-setup h2"), [
        "Columns",
        "Fields",
        "Seen by",
        "Who sees every card",
        "Delete",
      ]);
      assert.equal(all(".board-setup-item").length, 6);
      assert.match(all(".board-setup-item")[0], /^When a card enters.*Add an action$/);
      const stage = control("The stage of Blocked", "select") as HTMLSelectElement;
      await type(stage, "review");
      await settled();
      assert.equal((await now()).columns[3].stage, "review");
      await click("Move Blocked up");
      assert.equal((await now()).columns[2].name, "Blocked");
      await click("Take off Done");
      assert.equal((await now()).columns.length, 5);
      // Management sees every card from here on, and the page says so.
      await click("mgmt", '[aria-label="Who sees every card"] .board-option');
      await rt.idle();
      await settled();
      assert.deepEqual((await now()).watch, ["mgmt"]);
      assert.ok(control("mgmt", ".board-setup-seen button"));
      await click("Delete workflow…");
      assert.match(page(), /can't be brought back/);
    });
    await at(rt, "rita", `/workflow/${workflow}?in=mgmt`, () => assert.equal(tiles().length, 5));
    // By space there too, for who reaches them.
    await at(rt, "ana", `/workflow/${workflow}?in=mgmt`, async () => {
      await click("alpha3", ".board-option");
      assert.deepEqual(tiles(), ["Home page", "Launch day", "New site"]);
    });
    // One space's editor reads it: it's every space's.
    await at(rt, "bob", `/workflow/${workflow}?in=alpha&setup=`, () => {
      assert.match(page(), /Several spaces see this workflow/);
      assert.equal(document.querySelector(".board-setup select"), null);
      assert.equal(control("Delete workflow…"), undefined);
      assert.doesNotMatch(page(), /mgmt|beta/);
    });
  } finally {
    await rt.close();
  }
});

test("a card says what points to it, and is pointed to others found by title", async () => {
  const { rt, workflow, both, site, needs, links } = await made();
  const sheet = () => document.querySelector("dialog[open] .card-sheet")!;
  try {
    await at(rt, "bob", `/workflow/${workflow}?in=alpha&card=${both}`, async () => {
      assert.deepEqual(all(".card-from li"), [
        "Home pageDelivery · Backlogas its Epic",
        "A card you can't see",
      ]);
      assert.doesNotMatch(page(), /Beta's/);
      const box = await open("Find a card");
      // Not itself; and none of Beta's.
      assert.deepEqual([...box.querySelectorAll(".board-option")].map(said), [
        "Home pageDelivery · Backlog",
        "New siteDelivery · Backlog",
      ]);
      await type(box.querySelector("input")!, "site");
      await settled();
      await click("New siteDelivery · Backlog", ".board-option");
      assert.match(said(sheet()), /New siteDelivery · Backlog/);
      const { to } = await links("bob", both);
      assert.deepEqual(to.filter((l) => l.field === needs).map((l) => l.card?._id), [site]);
      // What he can't see stays as it was.
      assert.equal(to.length, 2);
    });
  } finally {
    await rt.close();
  }
});

test("the org's Workflows are all its reader sees, each saying which spaces use it", async () => {
  const it = await made();
  const { rt, call } = it;
  try {
    await call("bea", "workflow.create", { in: "beta", name: "Beta's own" });
    await call("ana", "workflow.create", { in: "*", name: "Ideas" });
    await at(rt, "ana", "/org?tab=workflows", () => {
      for (const name of ["Delivery", "Beta's own", "Ideas"]) assert.match(page(), RegExp(name));
      assert.ok(control("New workflow"));
    });
    await at(rt, "bob", "/org?tab=workflows", async () => {
      assert.match(page(), /Delivery/);
      assert.match(page(), /Ideas/);
      assert.doesNotMatch(page(), /Beta's own/);
      // Made there, it's for the spaces he says, of his: Alpha alone, and never Beta's name.
      await click("New workflow");
      assert.doesNotMatch(page(), /beta/);
      assert.match(page(), /Only the org's owners and admins say what all spaces see/);
      await type(control("The workflow's name")!, "Bob's");
      await click("Make the workflow");
    });
    const [bobs] = (await it.all<Workflow>("ana", "workflow")).filter((w) => w.name === "Bob's");
    assert.deepEqual(bobs.in, ["alpha"]);
    await at(rt, "nia", "/org?tab=workflows", () => {
      assert.match(page(), /Ideas/);
      assert.doesNotMatch(page(), /Delivery/);
    });
  } finally {
    await rt.close();
  }
});

test("who sees every card reads whose each is, by name, and filters by it; nobody else is told", async () => {
  const { rt, workflow, both, call, as } = await made();
  const path = `/workflow/${workflow}`;
  const names = (who: string) =>
    rt.query<Record<string, { name: string }[]>>(
      "workflow.spaces",
      { workflows: [workflow] },
      as(who),
    )
      .then((told) => told[workflow]?.map((space) => space.name));
  try {
    assert.equal(await names("rita"), undefined);
    await call("ana", "workflow.update", { workflow, watch: ["mgmt"] });
    await rt.idle();
    // Rita is in Management alone: the squads aren't hers to read, but for their names here.
    await at(rt, "rita", `${path}?in=mgmt`, async () => {
      assert.deepEqual(
        all("[data-card] .seen-tag-who").sort(),
        ["alpha", "alpha", "alpha, beta", "beta", "beta"],
      );
      await click("beta3", ".board-option");
      assert.deepEqual(tiles(), ["Beta's other", "Beta's secret", "Launch day"]);
    });
    await at(rt, "rita", `${path}?in=mgmt&card=${both}`, () => {
      assert.match(all(".card-sheet .seen-by-text").join(), /alpha, beta/);
      assert.deepEqual(all(".card-from .seen-tag-who").sort(), ["alpha", "beta"]);
    });
    await at(rt, "rita", `${path}?in=mgmt&setup=`, () => {
      assert.match(page(), /alpha \+2/);
    });
    // And nowhere else: what's beta's alone is a space she's not in.
    const own = await call<{ workflow: string }>("bea", "workflow.create", {
      in: "beta",
      name: "B",
    });
    await call("ana", "seen.set", { on: "workflow", id: own.workflow, in: ["beta", "mgmt"] });
    await at(rt, "rita", "/space/mgmt?tab=workflows", () => {
      assert.match(page(), /alpha \+2/);
      assert.match(page(), /mgmt, 1 more space/);
    });
    // Bob sees Alpha's cards, not every one: Beta and Management are never named to him.
    for (const who of ["bob", "gus", "bea"]) assert.equal(await names(who), undefined);
    await at(rt, "bob", `${path}?in=alpha`, () => {
      assert.doesNotMatch(document.body.innerHTML, /beta|mgmt/);
    });
  } finally {
    await rt.close();
  }
});
