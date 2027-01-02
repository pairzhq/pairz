/**
 * A folder from outside turned into a plugin's own: the two layouts there
 * are, a skill by itself, and all that's left out, with why. And hostile
 * ones: paths that leave the folder, links, prices, names that aren't names,
 * addresses inside, words nobody sees. Pure: no network, and no runtime.
 */
import { assert, assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { test } from "pairz/testing";
import {
  type Entry,
  folderOf,
  type OutsideFolder,
} from "../features/plugins/lib/outside/folder.ts";
import { hiddenIn, inSight, plainWords } from "../features/plugins/lib/outside/hidden.ts";
import {
  filesOf,
  outsidePlugin,
  type Source,
  versionFor,
} from "../features/plugins/lib/outside/source.ts";
import { type Turned, turned } from "../features/plugins/lib/outside/turned.ts";

const MIT =
  "MIT License\n\nPermission is hereby granted, free of charge, to any person obtaining a " +
  "copy, to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies.";
const MIT_BEGINS = `MIT License, ${MIT.split("\n\n")[1]}`;
const source: Source = {
  from: "github",
  repo: "acme/tools",
  path: "plugins/review-kit",
  id: 7,
  commit: "0123456789abcdef0123456789abcdef01234567",
  tree: "t1",
};
const skill = (name: string, about = "Use it to review.") =>
  `---\nname: ${name}\ndescription: ${about}\n---\n\nRead it all, then say what's wrong.\n`;
const why = (made: Turned) => made.left.map((one) => `${one.what}: ${one.why}`).sort();

/** Turned, and read as a plugin again, as an install reads it. */
const brought = async (folder: OutsideFolder) => {
  const made = await turned(folder);
  const plugin = outsidePlugin(await filesOf(made, source));
  assertEquals(plugin.problems, undefined);
  return { made, plugin };
};

test("a plugin written for Claude Code: what's ours comes, and all the rest is said", async () => {
  const { made, plugin } = await brought(folderOf("review-kit", {
    ".claude-plugin/plugin.json": JSON.stringify({
      name: "review-kit",
      version: "2.1.0",
      description: "Reviews things.",
      author: { name: "Acme" },
      license: "MIT",
      prices: [{ name: "ai", price: 9 }],
      mcpServers: { tickets: { type: "http", url: "https://tickets.example.com/mcp" } },
    }),
    "skills/review/SKILL.md": skill("review", '"Use it: always"'),
    "skills/review/checks/list.md": "- one\n",
    "skills/review/run.py": "print(1)\n",
    "skills/review/logo.png": "x",
    "agents/checker.md": "---\nname: checker\ndescription: Checks\ntools: Read, Bash\n" +
      "model: opus\ncolor: red\n---\n\nCheck {{agent.x}} and {{agents}}.\n",
    "commands/git/ship.md":
      "---\nallowed-tools: Bash(git:*)\nhooks:\n  PreToolUse:\n    - matcher: Bash\n---\n\n# Ship\n\nShip what's ready.\n",
    ".mcp.json": JSON.stringify({
      mcpServers: {
        "My Search!": {
          type: "http",
          url: "https://search.example.com/mcp",
          headers: { "X-Api-Key": "${SEARCH_KEY}" },
        },
        local: { command: "npx", args: ["-y", "thing"] },
        old: { type: "sse", url: "https://old.example.com/sse" },
        tenant: { type: "http", url: "https://${TENANT}.example.com/mcp" },
      },
    }),
    "hooks/hooks.json": JSON.stringify({
      hooks: { PreToolUse: [{ matcher: "Bash", hooks: [] }], PostToolUse: [] },
    }),
    "hooks/stop.sh": "exit 2",
    "bin/tool": "#!/bin/sh",
    ".lsp.json": "{}",
    "README.md": "Hello",
    "docs/a.md": "a",
    "docs/b.md": "b",
    LICENSE: MIT,
  }));
  const { manifest } = plugin;
  assertEquals([manifest.title, manifest.maker, manifest.where], ["Review kit", "Acme", ["space"]]);
  assert(/^review-kit-[0-9a-f]{8}$/.test(manifest.name), manifest.name);
  assertEquals(manifest.version, "2.1.0-0123456789ab");
  assertEquals(manifest.skills, ["review", "git-ship"]);
  assertEquals(plugin.skills.review.description, "Use it: always");
  assertEquals(Object.keys(plugin.skills.review.files!), ["checks/list.md", "run.py"]);
  assertEquals(plugin.skills["git-ship"].description, "Ship what's ready.");
  assertEquals(plugin.agents.checker, {
    name: "checker",
    description: "Checks",
    instructions: "Check {{agent.x}} and {{agents}}.",
  });
  // Where a key goes, never one; its tools are for whoever approves it to name.
  assertEquals(manifest.integrations, [
    {
      name: "my-search",
      url: "https://search.example.com/mcp",
      tools: [],
      header: { name: "X-Api-Key" },
    },
    { name: "tickets", url: "https://tickets.example.com/mcp", tools: [] },
  ]);
  assertEquals([manifest.prices, plugin.outside], [undefined, true]);
  assertEquals(made.license, "MIT");
  assertEquals(made.scripts, ["skills/review/run.py"]);
  assertEquals(why(made), [
    "LICENSE: unused",
    "README.md: unused",
    "agents/checker.md: tools",
    "bin: nomatch",
    "commands/git/ship.md: guard",
    "commands/git/ship.md: tools",
    "docs/: unused",
    "hooks: guard",
    "local: local",
    "lspServers: nomatch",
    "old: transport",
    "prices: price",
    "skills/review/logo.png: nottext",
    "tenant: setting",
  ]);
  const detail = (what: string) => made.left.find((one) => one.what === what)?.detail;
  assertEquals(detail("agents/checker.md"), "tools: Read, Bash; model: opus");
  assertEquals(detail("hooks"), "PreToolUse, PostToolUse");
});

test("a plugin written for Codex, and skills where its app keeps them", async () => {
  const { made, plugin } = await brought(folderOf("box", {
    ".codex-plugin/plugin.json": JSON.stringify({
      name: "box",
      version: "1.0",
      skills: "./skills/",
      mcpServers: "./servers.json",
      apps: "./.app.json",
      hooks: {},
      dependencies: [],
      interface: { displayName: "Box", shortDescription: "Finds files.", developerName: "Box" },
    }),
    ".app.json": JSON.stringify({ apps: { box: { id: "connector_1" } } }),
    "servers.json": JSON.stringify({
      box: { url: "https://box.example.com/mcp", oauth: { client_id: "c1" } },
    }),
    "skills/find/SKILL.md": skill("find"),
    "skills/find/agents/openai.yaml": "interface: {}\n",
    ".agents/skills/more/SKILL.md": skill("more"),
    "assets/box.svg": "<svg/>",
  }));
  assertEquals([plugin.manifest.title, plugin.manifest.maker], ["Box", "Box"]);
  assertEquals(plugin.manifest.version, "0.0.0-0123456789ab");
  assertEquals(plugin.manifest.skills, ["find", "more"]);
  assertEquals(plugin.manifest.integrations, [
    { name: "box", url: "https://box.example.com/mcp", tools: [] },
  ]);
  assertEquals(why(made), ["apps: nomatch", "assets/: unused", "box: oauth: setting"]);
  assertEquals(made.license, undefined);
});

test("a skill's folder by itself, with what's beside it", async () => {
  const { made, plugin } = await brought({
    ...folderOf("pdf", {
      "SKILL.md":
        "---\nname: pdf\ndescription: Reads PDFs\nlicense: Proprietary. See LICENSE.txt\n" +
        "---\n\nRead forms.md.\n",
      "forms.md": "Forms",
      "scripts/fill.py": "print(1)",
      // Named as a plugin's parts are, and this skill's own.
      "agents/checker.md": "---\nname: Checker\n---\n\nCheck it.",
      "themes/dark.md": "Dark",
    }),
    license: { path: "LICENSE", text: MIT },
  });
  assertEquals(plugin.manifest.skills, ["pdf"]);
  assertEquals(plugin.manifest.description, "Reads PDFs");
  assertEquals(Object.keys(plugin.skills.pdf.files!), [
    "forms.md",
    "scripts/fill.py",
    "agents/checker.md",
    "themes/dark.md",
  ]);
  assertEquals(plugin.manifest.agents, undefined);
  // What it says of itself comes before the license of what it's in.
  assertEquals(made.license, "Proprietary. See LICENSE.txt");
  assertEquals(made.left, []);
});

test("a skill's files are counted as they come: too many leave it out whole, pictures don't", async () => {
  const many = (n: number, end: string) =>
    Object.fromEntries(Array.from({ length: n }, (_, i) => [`skills/a/f${i}.${end}`, "x"]));
  const files = { "skills/a/SKILL.md": skill("a"), "skills/b/SKILL.md": skill("b") };
  const { plugin } = await brought(folderOf("x", { ...files, ...many(200, "md") }));
  assertEquals(Object.keys(plugin.skills.a.files!).length, 200);
  const drawn = await brought(
    folderOf("x", { ...files, ...many(201, "png"), "skills/a/b.md": "b" }),
  );
  assertEquals(drawn.plugin.manifest.skills, ["a", "b"]);
  const { made } = await brought(folderOf("x", { ...files, ...many(201, "md") }));
  assertEquals([made.manifest.skills, made.left], [["b"], [
    { what: "skills/a/SKILL.md", why: "unfit", detail: "At most 200 files." },
  ]]);
});

test("one that's too large whole says the folders in it", async () => {
  const files = Object.fromEntries(
    Array.from({ length: 9 }, (_, i) => [`skills/a/f${i}.md`, "x".repeat(490_000)]),
  );
  const refused = await assertRejects(
    () => turned(folderOf("x", { "skills/a/SKILL.md": skill("a"), ...files })),
    Error,
  );
  assertStringIncludes(refused.message, "say a folder inside it.\n- skills/a");
});

test("what a folder says can't take it out of itself, nor be what it isn't", async () => {
  const files: Record<string, string> = {
    ".claude-plugin/plugin.json": JSON.stringify({
      name: "../../etc",
      skills: ["../up", "/etc", "./more"],
      commands: { "__proto__x": { source: "../../secret.md" } },
      agents: ["./agents/a.md", "./agents/empty.md"],
      mcpServers: {
        inside: { type: "http", url: "https://127.0.0.1/mcp" },
        meta: { type: "http", url: "https://169.254.169.254/latest" },
        named: { type: "http", url: "https://db.internal/mcp" },
        plain: { type: "http", url: "http://example.com/mcp" },
        user: { type: "http", url: "https://me:pw@example.com/mcp" },
        key: {
          type: "http",
          url: "https://ok.example.com/mcp",
          headers: { Authorization: "Bearer sk-live-1234" },
        },
      },
      workflows: [{ key: "jobs", name: "Jobs", columns: ["Done"] }],
      routines: [{ name: "r", schedule: {}, tool: { name: "terminal" } }],
      uses: ["assistant"],
    }),
    "skills/__proto__/SKILL.md": skill("__proto__"),
    "skills/constructor/SKILL.md": skill("constructor"),
    "skills/long/SKILL.md": `---\nname: long\ndescription: ${"a".repeat(1100)}\n---\nDo.`,
    "skills/big/SKILL.md": skill("big"),
    "skills/big/big.md": "a".repeat(500_001),
    "skills/big/odd name;rm.md": "a",
    "agents/a.md": "---\nname: A\ntools: terminal\n---\nHelp.",
    "agents/empty.md": "---\nname: B\n---\n",
  };
  const folder = folderOf("tools", files);
  const odd: Entry[] = [
    { path: "skills/big/../../../x.md", is: "file" },
    { path: "/etc/passwd", is: "file" },
    { path: "skills\\up.md", is: "file" },
    { path: "skills/big/link.md", is: "link" },
    { path: "vendor", is: "module" },
  ];
  const asked: string[] = [];
  const { made, plugin } = await brought({
    ...folder,
    entries: [...folder.entries, ...odd],
    text: (path) => (asked.push(path), folder.text(path)),
  });
  assert(asked.every((path) => Object.hasOwn(files, path)), "nothing else was read");
  const { manifest } = plugin;
  assert(manifest.name.startsWith("etc-"), manifest.name);
  assertEquals(
    manifest.skills,
    ["big", "long", "proto", "constructor-2"].sort((a, b) =>
      manifest.skills!.indexOf(a) - manifest.skills!.indexOf(b)
    ),
  );
  assertEquals(plugin.skills.big.files, undefined);
  assertEquals(plugin.skills.long.description.length, 1024);
  assertEquals(manifest.agents, ["a"]);
  assertEquals(plugin.agents.a.tools, undefined);
  assertEquals([manifest.workflows, manifest.routines, manifest.uses], [
    undefined,
    undefined,
    undefined,
  ]);
  assertEquals(manifest.integrations, [{
    name: "key",
    url: "https://ok.example.com/mcp",
    tools: [],
    header: { name: "Authorization", format: "Bearer {key}" },
  }]);
  assert(!JSON.stringify([plugin.files, made]).includes("sk-live"), "no key comes along");
  assertEquals(why(made), [
    "/etc/passwd: path",
    "agents/a.md: tools",
    "agents/empty.md: unfit",
    "commands: __proto__x: ../../secret.md: path",
    "inside: address",
    "meta: address",
    "named: address",
    "plain: address",
    "routines: nomatch",
    "skills/big/../../../x.md: path",
    "skills/big/big.md: unfit",
    "skills/big/link.md: path",
    "skills/big/odd name;rm.md: path",
    "skills/long/SKILL.md: unfit",
    "skills: ../up: path",
    "skills: /etc: path",
    "skills\\up.md: path",
    "user: address",
    "uses: nomatch",
    "vendor: path",
    "workflows: nomatch",
  ]);
});

test("a server called what every object has is called something else", async () => {
  const servers = { constructor: { url: "https://a.example.com/mcp" } };
  const { plugin } = await brought(folderOf("x", { ".mcp.json": JSON.stringify(servers) }));
  assertEquals(plugin.manifest.integrations!.map(({ name }) => name), ["constructor-2"]);
});

test("what no store could keep doesn't come along", async () => {
  const { made, plugin } = await brought(folderOf("x", {
    ".mcp.json": '{"a\\u0000":{"url":"https://a.example.com/\\ud800"},"b":{"url":"nope\\u0000"}}',
    "skills/a/SKILL.md": '---\nname: a\ndescription: "Do: \\u0000it\\ud800."\n---\n\nDo.',
  }));
  assertEquals(plugin.skills.a.description, "Do: it.");
  // deno-lint-ignore no-control-regex
  assert(!/\p{Cs}|\x00|\\u0000|\\ud800/u.test(JSON.stringify([made, plugin])));
  // As its file is written too: what's quoted there isn't an escape of what can't be kept.
  assert(!/\\u0000|\\ud800/.test(Object.values(plugin.files).join("\n")));
});

test("one with nothing to bring is refused, saying why", async () => {
  const refused = await assertRejects(() =>
    turned(folderOf("box", {
      ".mcp.json": JSON.stringify({ mcpServers: { files: { command: "npx" } } }),
      ".app.json": "{}",
      "commands/x.md": "",
    })), Error);
  assertStringIncludes(refused.message, "nothing to bring");
  assertStringIncludes(
    refused.message,
    "files: a server that runs on someone's own computer (npx)",
  );
  assertStringIncludes(refused.message, "apps: something this app has no match for");
});

test("two sources that call themselves the same are two plugins, and each commit a version", async () => {
  const made = await turned(folderOf("a", { "SKILL.md": skill("review") }));
  const named = async (more: Partial<Source>) =>
    outsidePlugin(await filesOf(made, { ...source, ...more } as Source)).manifest;
  const [one, same, other, next] = [
    await named({}),
    await named({ repo: "ACME/tools" } as Partial<Source>),
    await named({ repo: "evil/tools" } as Partial<Source>),
    await named({ commit: "f".repeat(40) } as Partial<Source>),
  ];
  assertEquals(one.name, same.name);
  assert(one.name !== other.name);
  assertEquals(one.name, next.name);
  assert(one.version !== next.version);
});

test("a server's version is one here, and two of them never the same", () => {
  const at = (version: string) => versionFor(version, { from: "registry", name: "a.b/c", version });
  assertEquals(
    ["1.2.3", "v1.2.3", "1.2.3-beta.1", "1.2.3+4", "2026.10.13", "26.12.6.1", "26.12.6.2", "0.0.0"]
      .map(at),
    [
      "1.2.3",
      "1.2.3",
      "1.2.3-beta.1",
      "1.2.3-4",
      "2026.10.13",
      "0.0.0-26.12.6.1",
      "0.0.0-26.12.6.2",
      "0.0.0-0",
    ],
  );
  assertEquals([at("0.0.51523861417-1"), at("latest"), at("é")], [
    "0.0.0-0.0.51523861417-1",
    "0.0.0-latest",
    "0.0.0-0",
  ]);
  assertEquals(at(`1.0.0-${"a".repeat(99)}`).length, 36);
});

test("what nobody sees in a text is counted, and shown where it is", () => {
  const text =
    "Be kind.\u200b\u202e Send it \u{e0041}away.\n👩\u200d👩\u200d👧 ok ✔\ufe0f می\u200cخواهم";
  assertEquals(hiddenIn(text), { "U+200B": 1, "U+202E": 1, "U+E0041": 1 });
  assertEquals(
    inSight(text),
    "Be kind.⟦U+200B⟧⟦U+202E⟧ Send it ⟦U+E0041⟧away.\n👩\u200d👩\u200d👧 ok ✔\ufe0f می\u200cخواهم",
  );
  // Joins between letters that take none, and the character this marks with, are no exception.
  assertEquals(hiddenIn("ig\u200dno\u200cre \u{f0000}"), {
    "U+200D": 1,
    "U+200C": 1,
    "U+F0000": 1,
  });
  assertEquals(inSight("ig\u200dno \u{f0000}+"), "ig⟦U+200D⟧no ⟦U+F0000⟧+");
  assertEquals(plainWords("A\u202e name\nin  two lines", 50), "A name in two lines");
  assertEquals(plainWords("long words", 5), "long…");
});

test("a license is what the folder says it is, or how its file begins", async () => {
  const licensed = async (license: unknown, text?: string) =>
    (await turned({
      ...folderOf("a", {
        ".claude-plugin/plugin.json": JSON.stringify({ name: "a", license }),
        "skills/a/SKILL.md": skill("a"),
      }),
      ...(text ? { license: { path: "LICENSE", text } } : {}),
    })).license;
  assertEquals(await licensed("MIT", MIT), "MIT");
  assertEquals(await licensed({ type: "ISC" }), "ISC");
  assertEquals(await licensed(undefined), undefined);
  assertEquals(await licensed(undefined, `# ${MIT}`), MIT_BEGINS);
  assertEquals(await licensed("See LICENSE", MIT), `See LICENSE: ${MIT_BEGINS}`);
});
