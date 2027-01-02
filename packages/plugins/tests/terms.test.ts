/**
 * What another version asks a yes for, against what was agreed to: more
 * access and prices new, higher, moved or gone; and nothing for less.
 */
import { assertEquals } from "@std/assert";
import { test } from "pairz/testing";
import { type Plugin, pluginOf } from "../contract.ts";
import { differences } from "../features/plugins/lib/differ.ts";
import { asksOf, termsOf } from "../features/plugins/lib/terms.ts";

const done = {
  name: "done",
  on: "card.updated",
  where: { "doc.workflow": "{{workflow.jobs}}" },
  once: "doc._id",
  price: 5,
};
const ai = { name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 0 };

const saying = (more: Record<string, unknown> = {}, tools = "read"): Plugin =>
  pluginOf({
    "plugin.json": JSON.stringify({
      agents: ["reader"],
      integrations: [{ name: "s", url: "https://s.example.com", tools: ["find"] }],
      routines: [{ name: "Go", schedule: { kind: "event", on: "card.created" } }],
      prices: [done, ai],
      ...more,
    }),
    "agents/reader.md": `---\nname: Reader\ntools: ${tools}\n---\nRead.`,
  });

const asks = async (next: Plugin, had = saying()) =>
  asksOf(await termsOf(had), await termsOf(next));
const priced = async (...prices: unknown[]) => {
  const { charges = [], usual = [] } = await asks(saying({ prices })) ?? {};
  return [charges.map(({ now }) => now.name), usual.map(({ name }) => name)];
};

test("another version asks for what it reaches past the last one, and for nothing less", async () => {
  assertEquals(await asks(saying()), undefined);
  assertEquals(await asks(saying({ integrations: [], routines: [] }, "")), undefined);
  const more = await asks(saying({
    uses: ["helper"],
    integrations: [
      { name: "s", url: "https://s.example.com", tools: ["find", "write"] },
      { name: "t", url: "https://t.example.com", tools: ["ask"] },
    ],
    routines: [
      { name: "Go", schedule: { kind: "event", on: ["card.created", "card.deleted"] } },
      { name: "Call", schedule: { kind: "hours", every: 1 }, tool: { name: "send" } },
    ],
  }, "read, delete"));
  assertEquals(more, {
    tools: ["delete", "send"],
    agents: ["helper"],
    integrations: [
      { name: "s", url: "https://s.example.com", tools: ["write"] },
      { name: "t", url: "https://t.example.com", tools: ["ask"] },
    ],
    events: ["card.deleted"],
    starts: ["Go"],
    charges: [],
    usual: [],
  });
});

test("a routine that starts more often, or on more, asks; so does one account for everyone", async () => {
  const daily = { name: "Sum up", schedule: { kind: "daily", time: "09:00" } };
  const had = saying({ routines: [daily] });
  assertEquals(await asks(saying({ routines: [{ ...daily, text: "Shorter." }] }), had), undefined);
  assertEquals(await asks(saying({ routines: [] }), had), undefined);
  const hourly = { ...daily, schedule: { kind: "hours", every: 1 } };
  assertEquals((await asks(saying({ routines: [hourly] }), had))!.starts, ["Sum up"]);
  // The same event, of any column now and not of one.
  const entering = (where: unknown) => ({
    name: "Go",
    schedule: { kind: "event", on: "card.updated", where },
  });
  const one = saying({ routines: [entering({ "doc.workflow": "b", "doc.column": "done" })] });
  const any = await asks(saying({ routines: [entering({ "doc.workflow": "b" })] }), one);
  assertEquals([any!.events, any!.starts], [[], ["Go"]]);

  const reached = { name: "s", url: "https://s.example.com", tools: ["find"] };
  const shared = await asks(saying({ integrations: [{ ...reached, mode: "space" }] }));
  assertEquals(shared!.integrations, [{ ...reached, mode: "space" }]);
  assertEquals(await asks(saying({ integrations: [{ ...reached, mode: "each" }] })), undefined);
});

test("a price asks when it's new, higher, another formula, for other things, or moved", async () => {
  const none: unknown[] = [[], []];
  assertEquals(await priced(done, ai), none);
  assertEquals(await priced({ ...done, price: 4, title: "Said better", cost: 3 }, ai), none);
  assertEquals(await priced(ai), none, "one that added a price goes: that's less");
  assertEquals(await priced({ ...done, price: 6 }, ai), [["done"], []]);
  assertEquals(await priced(done, ai, { ...done, name: "other" }), [["other"], []]);
  assertEquals(await priced({ ...done, price: { $add: [5] } }, ai), [["done"], []]);
  assertEquals(await priced({ ...done, once: undefined }, ai), [["done"], []]);
  assertEquals(await priced({ ...done, where: { "doc.column": "done" } }, ai), [["done"], []]);
  assertEquals(await priced(ai, done), [["ai", "done"], []], "the first that fits sets it");
  assertEquals(await priced(done), [[], ["ai"]], "its agents' work is at the usual price again");
  // One that follows what the work cost says no number, and asks all the same.
  const follows = (n: number) => ({ ...ai, price: { $multiply: ["$cost", n] } });
  const said = await asks(saying({ prices: [follows(3)] }), saying({ prices: [follows(2)] }));
  assertEquals(said!.charges.map(({ now }) => [now.name, now.price]), [["ai", undefined]]);
});

test("two of a part side by side: only where they say otherwise, a skill's files each by its path", () => {
  assertEquals(differences({ name: "A", text: "Hi. " }, { name: "A", text: "Hi.", post: "" }), []);
  assertEquals(
    differences({ tools: ["a", "b"], files: { "SKILL.md": "Mine", "own.md": "Hers" } }, {
      tools: ["a"],
      files: { "SKILL.md": "New", "more.md": "More" },
    }),
    [
      { what: "tools", yours: "a\nb", theirs: "a" },
      { what: "SKILL.md", yours: "Mine", theirs: "New" },
      { what: "more.md", yours: "", theirs: "More" },
      { what: "own.md", yours: "Hers", theirs: "" },
    ],
  );
});
