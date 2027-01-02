/**
 * Workflows', column actions' and documents' declarations, as `describe` reads them
 * (`pairz/describe`): their collections under the access rules, their Actions for people (an agent
 * working for one too, never a contact or someone signed out), their tools for agents, and the
 * listing's rules kept.
 */
import { assert, assertEquals } from "@std/assert";
import { describe } from "pairz/describe";
import { test } from "pairz/testing";
import { columnActions, documents, workflows } from "../mod.ts";

test("describe: workflows' collections, Actions and tools; listable", async () => {
  const b = await describe(workflows);
  assertEquals(b.requires, ["chat", "spaces"]);
  assertEquals(b.keeps.map((c) => [c.name, c.shared]), [["card", true], ["cardLink", false], [
    "workflow",
    true,
  ]]);
  // An upgrade is a deploy's, and the rest are other features' and workflows' own: nobody calls them.
  const own = [
    "board.upgradeStages",
    "card.follow",
    "card.gone",
    "card.link",
    "card.linked",
    "card.place",
    "card.seen",
    "workflow.renamed",
    "workflow.seen",
    "workflow.spaces",
  ];
  assertEquals(
    b.actions.filter((a) => a.callers?.person !== "yes").map((a) => a.name).sort(),
    own,
  );
  for (const a of b.actions.filter((a) => !own.includes(a.name))) {
    assertEquals(
      [
        a.name,
        a.helper,
        a.callers?.person,
        a.callers?.agent,
        a.callers?.contact,
        a.callers?.anonymous,
      ],
      [a.name, "people", "yes", "yes", "no", "no"],
    );
  }
  assertEquals(b.actions.find((a) => a.name === "card.create")!.tool, "create_card");
  assert(b.tools.some((t) => t.name === "read_workflow"));
  assertEquals(b.powers, ["guard"]);
  assert(b.listing.listable);
});

test("describe: documents' Actions are people's, and it's listable", async () => {
  const d = await describe(documents);
  assertEquals(d.requires, ["chat", "spaces"]);
  // `document.seen` is the code's own: who sees a doc is set by `seen.set`.
  for (const a of d.actions.filter((a) => a.name !== "document.seen")) {
    assertEquals([a.callers?.contact, a.callers?.anonymous], ["no", "no"], a.name);
  }
  assert(d.listing.listable);
});

test("describe: column actions keep nothing of their own, and are listable", async () => {
  const c = await describe(columnActions);
  assertEquals(c.requires, ["workflows", "routines"]);
  assertEquals([c.keeps, c.actions, c.tools], [[], [], []]);
  assert(c.listing.listable);
});
