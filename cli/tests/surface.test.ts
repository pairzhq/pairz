import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { byCollection, definePlugin, inPerson, people, type Plugin } from "../../runtime/mod.ts";
import { actsIn, keysIn, readsIn, surface } from "../surface.ts";
import { tempDir, test } from "../../testing/mod.ts";

/** An app's root with these files in it. */
const app = (files: Record<string, string>) => {
  const root = tempDir();
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
};

const shop = definePlugin({
  name: "shop",
  defaults: { allow: people },
  guard: byCollection({ sale: () => undefined, refund: () => true }),
  collections: {
    sale: {
      schema: {
        type: "object",
        properties: {
          total: { type: "number" },
          status: { enum: ["open", "paid"] },
          token: { type: "string" },
        },
        required: ["total"],
        additionalProperties: false,
      },
      private: ["token"],
      queries: { open: (sales) => sales.find({}) },
    },
  },
  actions: {
    "sale.refund": {
      description: "Refunds a sale",
      input: { type: "object", properties: { sale: { type: "string" } }, required: ["sale"] },
      allow: inPerson,
      as: "shop.refunds",
      run: () => {},
    },
    "sale.quote": {
      input: { type: "object", properties: { sku: { type: "string" } }, required: ["sku"] },
      allow: (_actor, input: { sku: string }) => input.sku !== "secret",
      run: () => {},
    },
    "sale.close": { run: () => {} },
  },
  processors: {
    receipt: { on: ["sale.updated", "sale.created"], as: "shop.mailer", run: () => {} },
  },
  schedules: { tally: { every: "1h", call: "sale.close" } },
  routes: {
    "/shop/hook": (request) => request.method === "POST" ? new Response() : new Response(null),
  },
  resources: {
    shared: { sale: { write: "manage" } },
    tools: { refund_sale: { action: "sale.refund", offer: true } },
  },
});

/** The app's own plugin, and others: Pairz's (identity), and one not in `plugins/`. */
const listed: Plugin[] = [
  definePlugin({
    name: "identity",
    actions: { "person.rename": { allow: people, run: () => {} } },
  }),
  shop,
  definePlugin({
    name: "elsewhere",
    actions: { "other.do": { allow: () => true, run: () => {} } },
  }),
];

const files = {
  "plugins/shop/lib/books.ts": `import { grant } from "pairz";
// ctx.as(grant("shop.old")) is gone; so is resources.old.
/** Sales past the reader's reach, for the books. */
export const books = (ctx) => ctx.as(grant("shop.books")).db.collection("sale");
export const everything = (ctx) => ctx.as().db;
export const limit = (ctx) => ctx.resources.shop?.limit ?? ctx.resources["model"];
`,
  "plugins/shop/tests/books.test.ts": `export const t = (ctx) => ctx.as(grant("shop.test"));\n`,
  "plugins/elsewhere.ts": `export const x = (ctx) => ctx.as();\n`,
};

const EXPECTED = `# SURFACE.md

<!-- Written by pairz gen from the app's own plugins. Don't edit it: run pairz gen. -->

What the app's own plugins (\`plugins/<name>/\`) let callers do, as they declare it: a fact a line,
the riskiest first. Reviewing a change, read this file's diff first, then the code behind its risky
lines. Callers: person · agent · contact · public · key, each ✓ (let in), ✗ (kept out) or
"depends on input". Pairz's plugins and installed packages' aren't here.

## \`shop\`

### Who may do what

- Action \`sale.close\`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
- Action \`sale.quote\`: person depends on input · agent depends on input · contact depends on input · public depends on input · key depends on input
- Action \`sale.refund\`: person ✓ · agent ✗ · contact ✗ · public ✗ · key ✗ · tool \`refund_sale\`
- query \`sale.open\`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓

### Goes past the caller

- Action \`sale.refund\` runs as grant \`shop.refunds\`
- Processor \`receipt\` runs as grant \`shop.mailer\`
- \`lib/books.ts\`: \`.as()\`, the system, which no rule restricts
- \`lib/books.ts\`: \`.as(grant("shop.books"))\`

### Rules

- guard on \`refund\`
- guard on \`sale\`
- shared \`sale\`: \`write: "manage"\`

### Data

- \`sale\`: closed schema
- \`sale.status\`: "open" | "paid"
- \`sale.token\`: string, private
- \`sale.total\`: number, required

### What reacts

- Processor \`receipt\`: hears \`sale.created\`, \`sale.updated\` · runs as grant \`shop.mailer\`
- schedule \`tally\`: every 1h, calls \`sale.close\`

### Routes

- \`/shop/hook\`: POST

### Tools for agents

- \`refund_sale\`: calls Action \`sale.refund\` · offered to every agent

### Settings it reads

- \`model\`
- \`shop\`
- \`shop.limit\`
`;

test("SURFACE.md says what the app's own plugins let callers do, riskiest first", async () => {
  const root = app(files);
  assert.equal(await surface(root, listed), EXPECTED);
});

test("SURFACE.md is the same whatever the plugins' order, and leaves out others' plugins", async () => {
  const root = app(files);
  const first = await surface(root, listed);
  assert.equal(await surface(root, [...listed].reverse()), first);
  assert.equal(await surface(root, listed), first);
  // Pairz's plugins, an installed package's or one written elsewhere: not the app's own.
  for (const word of ["identity", "person.rename", "elsewhere", "other.do", "shop.test"]) {
    assert.ok(!first.includes(word), word);
  }
  // A plugin whose folder holds no code says so in every section, in the same order.
  const empty = await surface(app({ "plugins/notes/README.md": "" }), [
    definePlugin({ name: "notes" }),
  ]);
  assert.deepEqual(
    empty.split("\n").filter((line) => line.startsWith("#")),
    [
      "# SURFACE.md",
      "## `notes`",
      "### Who may do what",
      "### Goes past the caller",
      "### Rules",
      "### Data",
      "### What reacts",
      "### Routes",
      "### Tools for agents",
      "### Settings it reads",
    ],
  );
  assert.equal(empty.match(/^- none$/gm)?.length, 8);
});

test("the scan finds what code does past its caller, and the settings it reads, in code only", () => {
  assert.deepEqual(
    actsIn(`
      // ctx.as(grant("commented"))
      /* ctx.as() */
      const writer = ctx.as(
        grant("chat.hand-over"),
      );
      const system = ctx?.as();
      await ctx.as(event.actor).call("x", {});
      const kept = grant(name);
      ctx.as(grant("chat.hand-over")).db;
    `),
    [".as()", ".as(event.actor)", '.as(grant("chat.hand-over"))', "grant(name)"],
  );
  assert.deepEqual(actsIn("const x = value as Thing; class A { as() {} }"), []);
  const code =
    `ctx.resources.orders?.limit; resources.tools[name]; resources?.["model"]; // resources.old`;
  assert.deepEqual(readsIn(code), ["model", "orders", "tools"]);
  assert.deepEqual(keysIn(code), ["orders.limit"]);
});
