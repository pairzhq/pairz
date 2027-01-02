/**
 * A plugin read from its files and checked against an app, with no runtime:
 * a whole one passes, and one that's wrong everywhere is told everything at
 * once, each problem once, with where it is. The app here is described by
 * hand, with what later features add: workflows with fields, routines that
 * start on an event, prices.
 */
import { assert, assertEquals } from "@std/assert";
import { type App, check, type Plugin, pluginOf, type Problem } from "../contract.ts";
import { filled, namesIn } from "../features/plugins/lib/names.ts";
import { idsOf } from "../features/plugins/lib/ids.ts";
import { readPlugin } from "../folder.ts";
import { tempDir, test } from "pairz/testing";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const closed = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const text = { type: "string" };
const texts = { type: "array", items: text };

const app: App = {
  kept: [],
  actions: {
    "skill.create": {
      input: closed(
        {
          in: text,
          name: text,
          description: { type: "string", minLength: 1 },
          instructions: { type: "string", minLength: 1 },
          files: { type: "array", items: closed({ path: text, text }) },
        },
        ["in", "name", "description", "instructions"],
      ),
    },
    "agent.create": {
      input: closed({
        in: text,
        name: { type: "string", minLength: 1 },
        description: { type: "string", maxLength: 60 },
        instructions: text,
        tools: texts,
        model: text,
        effort: text,
        icon: text,
        like: text,
      }, ["name"]),
    },
    "member.set": {},
    "workflow.create": {
      input: closed({
        in: text,
        name: text,
        description: text,
        columns: {
          type: "array",
          items: closed({ name: { type: "string", maxLength: 40 } }, ["name"]),
        },
        fields: {
          type: "array",
          items: closed({
            name: text,
            type: text,
            required: { type: "boolean" },
            options: texts,
          }, ["name"]),
        },
      }, ["in", "name"]),
    },
    "mcp.add": { input: closed({ name: text, url: text, tools: texts, mode: text, space: text }) },
    "routine.create": {
      input: closed({
        in: text,
        name: text,
        text,
        agent: text,
        tool: { type: "object" },
        routine: text,
        paused: { type: "boolean" },
        post: { enum: ["same", "new", "card"] },
        schedule: { type: "object" },
      }, ["in", "schedule"]),
    },
  },
  collections: {
    card: { schema: { type: "object", properties: { order: { type: "number" }, title: text } } },
    priceRule: { schema: {} },
  },
  events: ["card.created", "card.updated", "action.completed"],
  starts: ["card.created", "card.updated"],
  tools: ["read_workflow", "update_card", "send_message"],
  agents: ["assistant"],
};

const entering = (column: string) => ({
  "doc.workflow": "{{workflow.jobs}}",
  "doc.column": column,
  $or: [{ changed: { $exists: false } }, { changed: "column" }],
});

const MANIFEST = {
  format: 1,
  name: "reviews",
  version: "1.0.0",
  title: "Reviews",
  where: ["space"],
  skills: ["triage"],
  agents: ["reader", "checker"],
  uses: ["assistant"],
  integrations: [{ name: "search", url: "https://search.example.com/mcp", tools: ["search"] }],
  workflows: [{
    key: "jobs",
    name: "Reviews",
    columns: ["To do", "Reading it", "Done"],
    fields: [
      { name: "Page", type: "link", required: true },
      { name: "Pages read", type: "number" },
      { name: "Size", type: "choice", options: ["Small", "Large"] },
    ],
  }],
  routines: [{
    name: "Read it",
    schedule: {
      kind: "event",
      on: ["card.created", "card.updated"],
      where: entering("reading-it"),
    },
    agent: "reader",
    text: "Read {card.fields.page}.",
    post: "card",
  }, {
    name: "Every day",
    schedule: { kind: "daily", time: "09:00" },
    routine: "read-it",
  }],
  answers: "reader",
  start: "Ask {{agent.reader}}.",
  prices: [
    {
      name: "large",
      on: ["card.created", "card.updated"],
      where: { ...entering("done"), "doc.fields.size": "large" },
      once: "doc._id",
      price: { $add: [5, { $multiply: ["$doc.fields.pages-read", 0.4] }] },
      max: 20,
    },
    {
      name: "ai",
      use: { "tags.agent": { $in: "{{agents}}" } },
      price: { $multiply: ["$price", 0.8] },
    },
    {
      name: "pages",
      use: { "tags.agent": "{{agent.reader}}", type: "audit" },
      price: { $multiply: ["$use.quantities.pages", 1] },
      max: 3,
    },
  ],
};

const FILES: Record<string, string> = {
  "plugin.json": JSON.stringify(MANIFEST),
  "README.md": "Not part of it.",
  "skills/triage/SKILL.md": "---\nname: triage\ndescription: Sorting\n---\nAsk @{{agent.checker}}.",
  "skills/triage/templates/reply.md": "Hello {{customer}}",
  "agents/reader.md":
    "---\nname: Reader\ndescription: Reads\ntools: [read_workflow, 'update_card']\n---\n" +
    "Use {{skill.triage}} on {{workflow.jobs}}.",
  "agents/checker.md": "---\nname: Checker\ntools:\n  - read_workflow\n---\nCheck.",
};

/** The plugin with its manifest and files changed. */
const made = (manifest: Record<string, unknown> = {}, files: Record<string, string> = {}): Plugin =>
  pluginOf({
    ...FILES,
    "plugin.json": JSON.stringify({ ...MANIFEST, ...manifest }),
    ...files,
  });
const said = (problems: Problem[]) => problems.map(({ at, message }) => `${at}: ${message}`);

test("a plugin read from its files, or a folder: its skills, agents and manifest", async () => {
  const plugin = pluginOf(FILES);
  assertEquals(plugin.problems, undefined);
  assertEquals(plugin.skills, {
    triage: {
      description: "Sorting",
      instructions: "Ask @{{agent.checker}}.",
      files: { "templates/reply.md": "Hello {{customer}}" },
    },
  });
  // A list of tools reads the same however it's written.
  assertEquals(plugin.agents.reader.tools, ["read_workflow", "update_card"]);
  assertEquals(plugin.agents.checker, {
    name: "Checker",
    instructions: "Check.",
    tools: ["read_workflow"],
  });
  assertEquals(plugin.manifest.title, "Reviews");

  const folder = tempDir();
  for (const [path, body] of Object.entries({ ...FILES, ".DS_Store": "x" })) {
    mkdirSync(join(folder, path, ".."), { recursive: true });
    writeFileSync(join(folder, path), body);
  }
  const read = await readPlugin(folder);
  assertEquals(read, plugin);
  assertEquals(Object.keys(read.files), Object.keys(FILES).sort(), "in order, but hidden ones");
});

test("a whole plugin has nothing wrong with it", () => {
  assertEquals(said(check(pluginOf(FILES), app)), []);
});

test("everything wrong is told together, each thing once, with where it is", () => {
  const plugin = made({
    version: "one",
    colour: "red",
    skills: ["triage", "missing"],
    agents: ["reader"],
    uses: ["nobody", "reader"],
    integrations: [{ name: "search", url: "http://plain.example.com", tools: ["a"] }],
    workflows: [{
      key: "jobs",
      name: "Reviews",
      columns: ["To do", "to  do", "x".repeat(41)],
      fields: [
        { name: "Size", type: "choice" },
        { name: "size", type: "shape" },
      ],
    }, {
      key: "more",
      name: "More",
      columns: ["One"],
      fields: [{ name: "Note", type: "text", options: ["A"] }, { name: "note!", type: "text" }],
    }],
    routines: [
      {
        name: "A",
        schedule: { kind: "daily" },
        agent: "ghost",
        text: "Hi {{workflow.none}}",
        post: "wall",
      },
      {
        name: "B",
        schedule: { kind: "event", on: ["card.gone", "action.completed"] },
        routine: "c",
      },
      { name: "C", schedule: { kind: "daily" }, routine: "b" },
      { name: "D", schedule: { kind: "daily" }, routine: "z", tool: { name: "fly" } },
      { name: "A", schedule: { kind: "daily" }, text: "again" },
    ],
    answers: "ghost",
    start: "Say {{hello}}.",
    prices: undefined,
  }, { "agents/reader.md": "---\ntools: fly\nmood: calm\n---\n" });
  assertEquals(
    said(check(plugin, app)).sort(),
    [
      "agents/checker.md: plugin.json doesn't name it in agents",
      'agents/reader.md: "mood" isn\'t something an agent has',
      "agents/reader.md: it needs a name, in its front matter",
      "agents/reader.md: it needs instructions, under its front matter",
      'agents/reader.md: this app has no tool "fly"',
      "agents/reader.md: name: it is too short (0 < 1)",
      'plugin.json: answers: the plugin has no agent "ghost": it\'s one of agents or uses',
      'plugin.json: workflows[0].columns: two are called "to  do"',
      "plugin.json: workflows[0].columns[2].name: it is too long (41 > 40)",
      'plugin.json: workflows[0].fields: two are called "size"',
      "plugin.json: workflows[0].fields[0]: a choice has options, and only a choice",
      "plugin.json: workflows[0].fields[1].type: it's one of " +
      '"text", "number", "date", "choice", "checkbox", "link"',
      'plugin.json: workflows[1].fields: two are called "note!"',
      "plugin.json: workflows[1].fields[0]: a choice has options, and only a choice",
      "plugin.json: colour: there's no such field",
      "plugin.json: integrations[0].url: it's an https address",
      'plugin.json: routines[0].agent: the plugin has no agent "ghost": it\'s one of agents or uses',
      'plugin.json: routines[0].post: it\'s one of "same", "new", "card"',
      "plugin.json: routines[0].text: nothing in the plugin is called {{workflow.none}}",
      "plugin.json: routines[1].routine: it ends up running itself",
      'plugin.json: routines[1].schedule.on: in this app, "action.completed" doesn\'t start routines',
      'plugin.json: routines[1].schedule.on: this app has no event "card.gone"',
      'plugin.json: routines[1].schedule.where: say which workflow: "doc.workflow": "{{workflow.<key>}}"',
      "plugin.json: routines[2].routine: it ends up running itself",
      'plugin.json: routines[3].routine: the plugin has no routine "z"',
      'plugin.json: routines[3].tool: this app has no tool "fly"',
      "plugin.json: routines[3]: it does one thing: text to an agent, a tool, or another of its " +
      "routines",
      "plugin.json: routines[4]: say what it asks (text), and whom (agent)",
      ...[0, 2, 3, 4].map((i) =>
        `plugin.json: routines[${i}].schedule: Say at what time, as "09:00" (24-hour clock)`
      ),
      'plugin.json: routines[4]: two are called "a"',
      "plugin.json: start: nothing in the plugin is called {{hello}}",
      'plugin.json: uses[0]: this app has no agent "nobody"',
      'plugin.json: uses[1]: this app has no agent "reader"',
      "plugin.json: version: it does not match pattern",
      "skills/missing/SKILL.md: the file is missing",
      "skills/triage/SKILL.md: nothing in the plugin is called {{agent.checker}}",
    ].sort(),
  );
});

test("names every object has, and paths out of a skill, change nothing but what they're told", () => {
  const text = "---\nname: Constructor\n---\nBuild.";
  const plugin = made({
    skills: ["triage", "constructor"],
    agents: ["reader", "checker", "constructor"],
    workflows: [...MANIFEST.workflows, { key: "constructor", name: "Built", columns: ["One"] }],
  }, {
    "skills/__proto__/keys": "x",
    "skills/__proto__/SKILL.md": "x",
    "skills/constructor/keys": "x",
    "skills/constructor/SKILL.md": "---\ndescription: Building\n---\nBuild.",
    "skills/triage/../../../etc/hosts": "x",
    "agents/constructor.md": text,
  });
  // Reading it touched no object but its own.
  assertEquals("keys" in {}, false);
  assertEquals(typeof Object.keys, "function");
  assertEquals(plugin.agents["constructor"].instructions, "Build.");
  assertEquals(plugin.skills["constructor"].files, { keys: "x" });
  const no = '"constructor" can\'t be a name: pick another';
  assertEquals(said(check(plugin, app)), [
    "skills/__proto__/SKILL.md: plugin.json doesn't name it in skills",
    `plugin.json: workflows[1]: ${no}`,
    'skills/triage/SKILL.md: files: "../../../etc/hosts" isn\'t a plain path inside the skill ' +
    "(folders/name.md)",
    `skills/constructor/SKILL.md: ${no}`,
    `agents/constructor.md: ${no}`,
  ]);
});

test("a manifest that goes on and on is one thing wrong, whatever reads it", () => {
  const nest = (deep: number) => `${'{"$and":['.repeat(deep)}{}${"]}".repeat(deep)}`;
  const plugin = pluginOf({
    ...FILES,
    "plugin.json": `{"name":"reviews","prices":[{"name":"a","where":${nest(20_000)}}]}`,
  });
  assertEquals(said(check(plugin, app)), ["plugin.json: it's nested more than 20 deep"]);
});

test("prices that can't work are told: events, filters, what ties them, formulas", () => {
  const base = { on: "card.updated", where: { "doc.workflow": "{{workflow.jobs}}" } };
  const wrong = (price: Record<string, unknown>) =>
    said(check(made({ prices: [{ name: "one", ...price }] }), app))
      .map((line) => line.replace("plugin.json: prices[0]", ""));
  assertEquals(wrong({ ...base, price: 5 }), []);
  assertEquals(wrong({ ...base, cost: 1 }), []);
  assertEquals(wrong(base), [": it needs a price, or a cost"]);
  assertEquals(wrong({ ...base, price: 5, on: ["card.moved"] }), [
    '.on: this app has no event "card.moved"',
  ]);
  assertEquals(wrong({ where: base.where, price: 5 }), [
    ".on: say which events, or which usage (use), it prices",
  ]);
  // Tied to the plugin's own workflow or agents, always: not to any workflow, nor only in one case
  // of several.
  const untied = [
    { on: "card.updated", price: 5 },
    { on: "card.updated", where: { "doc.workflow": "b1" }, price: 5 },
    { on: "card.updated", where: { $or: [base.where, {}] }, price: 5 },
    { on: "card.updated", where: { "doc.workflow": { $ne: "{{workflow.jobs}}" } }, price: 5 },
    { use: { type: "llm" }, price: 0 },
    { use: { "tags.agent": "assistant" }, price: 0 },
    { use: { "tags.agent": "{{agent.assistant}}" }, price: 0 },
    { use: { "tags.agent": { $nin: "{{agents}}" } }, price: 0 },
  ];
  for (const price of untied) {
    assert(wrong(price)[0].startsWith(": it isn't tied to the plugin"), JSON.stringify(price));
  }
  // Columns and fields by their ids, wherever the filter names them.
  const either = { ...base.where, $or: [{ "doc.column": "gone" }] };
  assertEquals(wrong({ ...base, where: either, price: 5 }), [
    '.where["doc.column"]: the workflow "jobs" has no column "gone": it has to-do, reading-it, done',
  ]);
  assertEquals(wrong({ ...base, where: { ...base.where, "doc.fields.color": "red" }, price: 5 }), [
    '.where["doc.fields.color"]: the workflow "jobs" has no field "color": it has page, pages-read, size',
  ]);
  assertEquals(wrong({ ...base, where: { ...base.where, a: { $where: "1" } }, price: 5 }), [
    ".where: Unsupported filter operator $where",
  ]);
  assertEquals(wrong({ ...base, where: { ...base.where, $or: "x" }, price: 5 }).length, 1);
  // What a formula may be, and read.
  const formula = (price: unknown, more = {}) => wrong({ ...base, price, ...more });
  assertEquals(formula(-1), [".price: a price is 0 or more"]);
  assertEquals(formula("5"), ['.price: "5": a field starts with $']);
  assertEquals(formula({ $subtract: [1, 2] }).length, 1);
  assertEquals(formula({ $add: [1], $multiply: [2] }).length, 1);
  assertEquals(formula({ $add: [] }), [".price: $add needs something to work on"]);
  assertEquals(formula({ $add: [1, { $multiply: ["$doc.fields.page", 2] }] }), [
    '.price.$add[1].$multiply[0]: "$doc.fields.page": "Page" is a link, not a number',
  ]);
  assertEquals(formula("$doc.fields.none"), [
    '.price: "$doc.fields.none": the workflow has no field "none"',
  ]);
  assertEquals(formula("$doc.order"), []);
  assertEquals(formula("$doc.title"), [
    '.price: "$doc.title": it isn\'t a number those events have',
  ]);
  assertEquals(formula("$price"), [
    '.price: "$price": only a rule with `use` reads what an entry has',
  ]);
  assertEquals(formula("$changed").length, 1);
  // What it adds is an entry of the plugin's own: not where it prices others', nor called as they are.
  assertEquals(wrong({ use: { "tags.agent": { $in: "{{agents}}" } }, price: 0, once: "action" }), [
    ": it prices what others used (use), one by one: once and type are for an entry it adds",
  ]);
  assertEquals(wrong({ ...base, price: 1, type: "llm" }), [
    '.type: "llm" is what a use of the app\'s own is called',
  ]);
  assertEquals(wrong({ ...base, price: 1, type: "plugin" }), []);
  // What a tool reports can't charge more than the plugin says.
  const use = { "tags.agent": { $in: "{{agents}}" } };
  assertEquals(wrong({ use, price: "$use.quantities.pages" }), [
    ".max: a price that follows what a tool reports needs the most it may be",
  ]);
  assertEquals(wrong({ use, price: "$use.quantities.pages", max: 5 }), []);
  assertEquals(wrong({ use, price: "$use.subject", max: 5 }).length, 1);
});

test("what the app can't make yet is said, kind by kind: nothing is left out in silence", () => {
  const { "mcp.add": _, "agent.create": __, ...actions } = app.actions;
  const workflow = {
    input: closed({
      in: text,
      name: text,
      columns: { type: "array", items: closed({ name: text }, ["name"]) },
    }, ["in", "name"]),
  };
  const routine = {
    input: closed({
      in: text,
      name: text,
      text,
      agent: text,
      paused: { type: "boolean" },
      post: { enum: ["same", "new"] },
      schedule: closed({ kind: { enum: ["daily"] } }, ["kind"]),
    }, ["in", "schedule", "text", "agent"]),
  };
  const less: App = {
    ...app,
    actions: { ...actions, "workflow.create": workflow, "routine.create": routine },
    collections: { card: app.collections.card },
  };
  const lines = said(check(pluginOf(FILES), less));
  for (
    const line of [
      "plugin.json: integrations: this app can't install integrations yet",
      "plugin.json: agents: this app can't install agents yet",
      "plugin.json: prices: this app can't install prices yet",
      "plugin.json: workflows[0].fields: this app's workflows don't take it yet",
      'plugin.json: routines[0].schedule.kind: it\'s one of "daily"',
      "plugin.json: routines[1].routine: this app's routines don't take it yet",
    ]
  ) assert(lines.includes(line), `${line}\n\n${lines.join("\n")}`);
});

test("a manifest that isn't one says so, and nothing more", () => {
  const bad = (text: string | null) =>
    said(check(pluginOf(text === null ? {} : { "plugin.json": text }), app));
  assertEquals(bad(null), ["plugin.json: the file is missing"]);
  assertEquals(bad("[]"), ["plugin.json: it holds one object"]);
  assertEquals(bad("{").length, 1);
  // Shapes no reader expects are problems, not faults.
  const odd = made({
    workflows: [null, 3],
    routines: {},
    prices: ["x"],
    agents: "reader",
    skills: [4],
  });
  assert(check(odd, app).length > 4);
});

test("names in braces: filled whole or in words, others left as they're written", () => {
  const names = {
    workflow: { jobs: "b1" },
    agent: { reader: "reader-2" },
    skill: {},
    routine: {},
    agents: ["reader-2", "checker"],
  };
  assertEquals<unknown>(
    filled({
      a: "{{workflow.jobs}}",
      b: { $in: "{{agents}}" },
      c: ["{{ agent.reader }} and {{who}}"],
    }, names),
    { a: "b1", b: { $in: ["reader-2", "checker"] }, c: ["reader-2 and {{who}}"] },
  );
  assertEquals(filled("Ask {{agents}}.", names), "Ask reader-2, checker.");
  assertEquals(namesIn("{{a}} {b} {{ c.d }}"), ["a", "c.d"]);
});

test("the ids a workflow makes of names, as a plugin's prices say them", () => {
  assertEquals(idsOf(["To do", "In  review", "Não começado", "✨", "to-do", "A & B"], "column"), [
    "to-do",
    "in-review",
    "nao-comecado",
    "column",
    "to-do-2",
    "a-b",
  ]);
  assertEquals(idsOf(["✨", "constructor"], "field"), ["field", "constructor-2"]);
});

test("a plugin made when workflows went by board is told what to write, everywhere it says it", () => {
  const { workflows, ...manifest } = MANIFEST;
  const asBefore = (text: string) =>
    text.replaceAll("{{workflow.", "{{board.").replaceAll("doc.workflow", "doc.board")
      .replaceAll("read_workflow", "read_board");
  const old = pluginOf({
    ...FILES,
    "plugin.json": asBefore(JSON.stringify({ ...manifest, boards: workflows })),
    "agents/reader.md": asBefore(FILES["agents/reader.md"]),
  });
  const none = "nothing in the plugin is called {{board.jobs}}";
  assertEquals(said(check(old, app)).slice(0, 6), [
    "plugin.json: boards: it's called `workflows` now: `{{workflow.<key>}}` is one's id, and " +
    "`doc.workflow` a card's",
    `plugin.json: routines[0].schedule.where["doc.board"]: ${none}`,
    `plugin.json: prices[0].where["doc.board"]: ${none}`,
    `agents/reader.md: ${none}`,
    'agents/reader.md: this app has no tool "read_board"',
    'plugin.json: routines[0].schedule.where: say which workflow: "doc.workflow": ' +
    '"{{workflow.<key>}}"',
  ]);
});
