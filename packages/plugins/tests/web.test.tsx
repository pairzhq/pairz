/**
 * Plugins on the web: the list and a plugin's screen say only the app's
 * words, in each state it can be in, and prices read as people would say
 * them. Installing one in a page is examples/plugins/page.test.tsx.
 */
import { assertEquals, assertFalse, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setWords } from "pairz/web";
import { englishLeft, pseudoWords } from "pairz/testing/words";
import { test } from "pairz/testing";
import type { Imported, ImportLeftWhy, Listed, Offer, Shown, Update } from "../contract.ts";
import { chargeSaid, counted, formulaSaid } from "../features/plugins/lib/web/said.ts";
import { PluginList, PluginScreen } from "../features/plugins/lib/web/plugins.tsx";
import { Asked } from "../features/plugins/lib/web/changing.tsx";
import { Choices } from "../features/plugins/lib/web/start.tsx";
import {
  between,
  Bring,
  BroughtList,
  ImportShown,
  ServersFound,
} from "../features/plugins/lib/web/outside.tsx";
import { StartedWith } from "../features/plugins/lib/web/welcome.tsx";

const listed: Listed = {
  plugin: "reviews",
  title: "Nora",
  description: "Zyx",
  version: "1.0.0",
  state: "offered",
  adds: { agents: 2, skills: 1, boards: 1, routines: 1, integrations: 1, uses: 1 },
  charges: true,
};

const shown = (more: Partial<Shown> = {}): Shown => ({
  plugin: "reviews",
  title: "Nora",
  description: "Zyx",
  maker: "Qed",
  version: "1.0.0",
  state: "offered",
  manage: true,
  offered: true,
  adds: {
    skills: [{ name: "triage", description: "Zyx" }],
    agents: [{ name: "Rex", description: "Zyx", tools: ["peek"] }],
    boards: [{ name: "Jobs", columns: ["A", "B"], fields: [{ id: "pages", name: "Pp" }] }],
    routines: [{ name: "Vw" }],
  },
  reaches: {
    integrations: [{ name: "search", url: "https://s.example.com/mcp", tools: ["find"] }],
    tools: ["peek"],
    agents: ["Nor"],
  },
  charges: [
    {
      name: "a",
      title: "Aa",
      price: { $add: [5, { $multiply: ["$doc.fields.pages", 0.4] }] },
      max: 20,
      per: "once",
    },
    { name: "b", title: "Bb", price: 0, per: "use" },
    { name: "c", title: "Cc", per: "use" },
    { name: "d", title: "Dd", price: 1, per: "event" },
    { name: "e", title: "Ee", price: { $multiply: ["$price", 0.8] }, per: "use" },
  ],
  parts: 7,
  made: 0,
  problems: [],
  offers: [],
  edited: [],
  ...more,
});

const charge = (price: number) => ({ name: "d", title: "Dd", price, per: "event" as const });
const nothing = () => {};
const never = () => new Promise<never>(() => {});
const html = (node: ReactNode) =>
  renderToStaticMarkup(<>{node}</>).replace(/<svg[\s\S]*?<\/svg>/g, "")
    // Classes aren't words.
    .replace(/pairz-avatar-agent/g, "");
const screen = (more: Partial<Shown> = {}, refused?: string, space = "s1") =>
  html(
    <PluginScreen
      shown={shown(more)}
      space={space}
      onAsk={nothing}
      onGoOn={nothing}
      onTake={nothing}
      {...(refused ? { refused } : {})}
    />,
  );
const THERE = {
  state: "installed" as const,
  made: 7,
  start: "Go.",
  answers: { id: "rex", name: "Rex" },
};

const UPDATE: Update = {
  version: "2.0.0",
  adds: [{ part: "agents/vix", kind: "agents", name: "Vix" }],
  changes: [{ part: "skills/triage", kind: "skills", name: "triage" }],
  drops: [{ part: "routines/vw", kind: "routines", name: "Vw" }],
  keeps: [{ part: "agents/rex", kind: "agents", name: "Rex" }],
  asks: {
    tools: ["peek"],
    agents: [],
    integrations: [{ name: "s", url: "https://s.example.com/mcp", tools: ["find"] }],
    events: [],
    starts: [],
    charges: [
      { now: { name: "d", title: "Dd", price: 2, per: "event" }, before: charge(1) },
      { now: { name: "n", title: "Nn", price: 3, per: "once" } },
    ],
    usual: [{ name: "b", title: "Bb", price: 0, per: "use" }],
  },
};
const OFFERS: Offer[] = [
  {
    part: "skills/triage",
    kind: "skills",
    name: "triage",
    differences: [
      { what: "description", yours: "Zyx", theirs: "" },
      { what: "reply.md", yours: "Zyx", theirs: "Qed" },
    ],
  },
  { part: "agents/rex", kind: "agents", name: "Rex", gone: true, differences: [] },
];

const WHYS: ImportLeftWhy[] = [
  "local",
  "transport",
  "address",
  "setting",
  "hook",
  "guard",
  "program",
  "nomatch",
  "apps",
  "price",
  "tools",
  "nottext",
  "link",
  "path",
  "size",
  "unfit",
  "shortened",
  "unused",
];
const COPY = {
  digest: "d1",
  version: "1.0.0-0123456789ab",
  source: {
    from: "github" as const,
    repo: "qed/vv",
    path: "zz",
    id: 1,
    commit: "0123456789abcdef",
    tree: "t",
  },
  page: "https://github.com/qed/vv",
  left: WHYS.map((why) => ({ what: "Zz", why, detail: "Yy" })),
  scripts: ["zz.py"],
  at: "2026-12-01T09:00:00Z",
  byName: "Bo",
  maker: "Qed",
  files: [
    { path: "skills/zz/SKILL.md", text: "Zz\u27e6U+200B\u27e7 <b>yy</b>", hidden: { "U+200B": 1 } },
    { path: "agents/new.md", text: "Nn" },
    { path: "agents/zz.md", text: "Aa\nXx\nBb" },
  ],
  agents: [{ key: "zz", name: "Rex" }],
  integrations: [{
    name: "zz",
    url: "https://zz.example.com/mcp",
    tools: [],
    header: { name: "X-Zz" },
  }],
  problems: [],
};
const imported = (more: Partial<Imported> = {}): Imported => ({
  import: "zz@s1",
  plugin: "zz",
  title: "Nora",
  space: "s1",
  where: "Kk",
  by: "person:bo",
  byName: "Bo",
  at: "2026-12-01T09:00:00Z",
  page: COPY.page,
  state: "waiting",
  version: "1.0.0",
  approves: true,
  manage: true,
  waiting: COPY,
  tools: ["peek"],
  ...more,
});
const APPROVED = {
  ...COPY,
  license: { name: "Mm", shares: false },
  picks: {
    integrations: [{ name: "zz", tools: ["find"] }],
    agents: [{ name: "zz", tools: ["peek"] }],
    times: 1,
  },
  yesName: "Bo",
  yesAt: "2026-12-01T09:00:00Z",
};
const outside = (more: Partial<Imported> = {}, said?: { words: string; bad?: true }) =>
  html(
    <ImportShown
      shown={imported(more)}
      look={never}
      onApprove={nothing}
      onRefuse={nothing}
      onCheck={nothing}
      {...(said ? { said } : {})}
    />,
  );
const CHANGES: Imported["changes"] = [
  { path: "agents/new.md", is: "new" },
  { path: "agents/old.md", is: "gone", was: "Oo" },
  { path: "agents/zz.md", is: "changed", was: "Aa\nYy\nBb" },
];

test("one from outside is read whole before a yes, as text, with what nobody sees in sight", () => {
  const first = outside();
  for (
    const words of [
      "Zz\u27e6U+200B\u27e7 &lt;b&gt;yy&lt;/b&gt;",
      "https://zz.example.com/mcp",
      "X-Zz",
      "Commit 0123456789ab of qed/vv/zz",
      "No license was found",
      "that protection is gone",
      "characters nobody sees",
      "zz.py",
      ">Approve<",
      ">Refuse<",
    ]
  ) assertStringIncludes(first, words);
  assertStringIncludes(outside({ waiting: { ...COPY, problems: ["Zz"] } }), "disabled");
  const manager = outside({ approves: false });
  assertFalse(manager.includes(">Approve<"));
  assertStringIncludes(manager, "An owner or admin of the org approves it.");
  // Another version, beside the one that goes on: what's different, and the tools named before.
  const newer = outside({ state: "newer", approved: APPROVED, changes: CHANGES });
  for (const words of ["agents/new.md (new)", "agents/old.md (gone)", "agents/zz.md (changed)"]) {
    assertStringIncludes(newer, words);
  }
  assertStringIncludes(newer, 'data-tone="removed"');
  // A server at another address is as different as a file with other words.
  const was = JSON.stringify(
    [{ ...COPY.integrations[0], url: "https://old.example.com" }],
    null,
    2,
  );
  const moved = outside({
    state: "newer",
    approved: APPROVED,
    changes: [{ path: "plugin.json", is: "changed", was }],
  });
  assertStringIncludes(moved, "plugin.json (changed)");
  assertStringIncludes(moved, "https://old.example.com");
  assertStringIncludes(newer, "find");
  const { waiting: _, ...rest } = imported({ state: "approved", approved: APPROVED });
  const done = html(
    <ImportShown
      shown={rest}
      look={never}
      onApprove={nothing}
      onRefuse={nothing}
      onCheck={nothing}
    />,
  );
  assertStringIncludes(done, "Approved by Bo.");
  assertStringIncludes(done, "Its license may not let copies be shared.");
  assertStringIncludes(done, ">Save the tools<");
  assertEquals(between("a\nb\nc", "a\nx\ny\nc"), [
    { text: "a\n" },
    { text: "b\n", tone: "removed" },
    { text: "x\ny\n", tone: "added" },
    { text: "c" },
  ]);
  assertEquals(between("a", "a"), [{ text: "a" }]);
});

test("one from outside says so to everyone, whatever it calls itself", () => {
  assertStringIncludes(screen({ outside: "zz@s1", manage: false }), "From outside");
  const list = (one: Listed) => html(<PluginList plugins={[one]} space="s1" records={[]} />);
  assertStringIncludes(list({ ...listed, outside: "zz@s1" }), "From outside");
  assertFalse(list(listed).includes("From outside"));
});

test("what a plugin says of itself shows in the app's words, where it gives them", () => {
  const restore = setWords({
    "text.Zyx": "Descreve",
    "text.Go.": "Comece.",
    "text.Dd": "Por card",
    "text.Bb": "IA",
  });
  try {
    const agent = { id: "e", name: "Rex", description: "Zyx" };
    const started = {
      plugins: [{
        plugin: "a",
        title: "A",
        description: "Zyx",
        state: "installed" as const,
        start: "Go.",
        agents: [agent],
      }],
      others: [{ plugin: "f", title: "F", description: "Zyx" }],
    };
    for (
      const [drawn, words, times] of [
        [html(<PluginList plugins={[listed]} space="s1" records={[]} />), "Descreve", 1],
        [html(<Choices plugins={[listed]} onPick={() => Promise.resolve()} />), "Descreve", 1],
        // Its own, its agent's and its skill's.
        [screen(THERE), "Descreve", 3],
        [screen(THERE), "Comece.", 1],
        [screen(THERE), "Por card", 1],
        [html(<Asked asks={UPDATE.asks!} shown={shown()} />), "Por card", 1],
        [html(<Asked asks={UPDATE.asks!} shown={shown()} />), "IA", 1],
        [html(<StartedWith started={started} call={never} space="s1" />), "Descreve", 3],
        [html(<StartedWith started={started} call={never} space="s1" />), "Comece.", 1],
      ] as const
    ) {
      assertEquals(drawn.split(words).length - 1, times, words);
      assertFalse(/Zyx|Go\.|Dd|Bb/.test(drawn), drawn);
    }
  } finally {
    restore();
  }
});

test("with every word replaced, plugins show no English of their own", () => {
  const restore = setWords(pseudoWords("plugins"));
  try {
    const all = [
      html(<PluginList plugins={[listed]} space="*" records={[]} />),
      html(<PluginList plugins={[]} space="s1" records={[]} />),
      html(
        <PluginList
          plugins={[{ ...listed, state: "installing" }, {
            ...listed,
            plugin: "b",
            state: "removing",
          }]}
          space="s1"
          records={[{ plugin: "reviews", space: "*", problem: "X" }]}
        />,
      ),
      screen(),
      screen({ manage: false }),
      screen({ problems: ["X"] }),
      screen({ state: "installing", made: 2 }),
      screen({ state: "installing", made: 2 }, "X"),
      screen(THERE),
      screen({ offered: false, state: "installed" }),
      screen({ state: "updating", problem: "X" }),
      screen({ state: "removing" }),
      screen({ ...THERE, update: UPDATE }),
      screen({ ...THERE, update: UPDATE, problems: ["X"] }),
      screen({ ...THERE, offers: OFFERS }, "X"),
      html(
        <PluginList
          plugins={[{ ...listed, state: "installed", newer: true }, {
            ...listed,
            plugin: "b",
            everywhere: true,
          }]}
          space="s1"
          records={[]}
        />,
      ),
      screen({ outside: "zz@s1" }),
      screen({
        reaches: {
          integrations: [{ name: "s", url: "https://s.example.com/mcp", tools: [] }],
          tools: [],
          agents: [],
        },
      }),
      outside(),
      outside({ approves: false, byName: "" }, { words: "X" }),
      outside({ state: "newer", approved: APPROVED, changes: CHANGES, gone: "2026-12-02" }),
      outside({ problem: "X", waiting: { ...COPY, problems: ["X"] } }, { words: "X", bad: true }),
      outside({
        waiting: {
          ...COPY,
          source: { from: "registry", name: "com.example/zz", version: "1.0.0" },
        },
      }),
      html(<Bring call={never} space="s1" />),
      html(<ServersFound servers={[]} onBring={nothing} />),
      html(
        <ServersFound
          servers={[{ name: "com.zz/yy", title: "Zz", description: "Qq", url: "https://zz.dev" }]}
          onBring={nothing}
        />,
      ),
      html(<BroughtList org imports={[imported(), imported({ import: "b", state: "newer" })]} />),
      html(
        <BroughtList
          org={false}
          imports={[imported({ gone: "2026-12-02" }), imported({ import: "b", state: "approved" })]}
        />,
      ),
      screen({ charges: [], reaches: { integrations: [], tools: [], agents: [] } }),
      screen({ ...THERE, everywhere: true }),
      screen({ ...THERE, everywhere: true, manage: false }),
      screen({ everywhere: true }),
      screen({ everywhere: true, manage: false }),
      screen({ manage: false }, undefined, "*"),
      screen({ ...THERE, spaces: [] }, undefined, "*"),
      screen({ ...THERE, spaces: ["A", "B"] }, undefined, "*"),
      html(<Choices plugins={[listed]} onPick={() => Promise.resolve()} />),
      html(<StartedWith started={{ plugins: [], others: [] }} call={never} />),
      html(
        <StartedWith
          started={{
            plugins: [
              { plugin: "a", title: "A", from: "B", state: "installed", start: "C", agents: [] },
              { plugin: "d", title: "D", state: "installing", agents: [{ id: "e", name: "E" }] },
            ],
            others: [{ plugin: "f", title: "F" }],
          }}
          call={never}
          space="s1"
        />,
      ),
    ];
    // Where a file is isn't words.
    all.map((markup) => markup.replace(/(skills|agents)\//g, ""))
      .forEach((markup, i) => assertEquals(englishLeft(markup, "plugins"), [], `output ${i}`));
    for (
      const key of [
        "install",
        "adds",
        "reaches",
        "charges",
        "progress",
        "goOn",
        "ask",
        "everywhere",
        "introOrg",
        "notOnHere",
        "orgChanges",
        "onNowhere",
        "startWith",
        "arriving",
        "others",
      ]
    ) {
      assertStringIncludes(all.join("\n"), `«plugins.${key}»`);
    }
  } finally {
    restore();
  }
});

test("a plugin's numbers read as people say them", () => {
  assertEquals(counted({ agents: 2, boards: 1, skills: 1 }), "2 agents, 1 skill, and 1 board");
  assertEquals(counted({ routines: 1, prices: 2 }), "1 routine");
  const { adds, charges } = shown();
  assertEquals(charges.map((one) => chargeSaid(one, adds.boards)), [
    "$5.00 + Pp × $0.40 for each one, at most $20.00",
    "No charge",
    "Follows what was used",
    "$1.00 each time",
    "the usual price × 80% for each use by its agents",
  ]);
  assertEquals(
    formulaSaid({ $multiply: [2, { $add: [1, "$doc.order"] }] }, []),
    "$2.00 × ($1.00 + order)",
  );
});

test("its screen, in each state: who may install, what's wrong, how far it is, what's first", () => {
  assertStringIncludes(screen(), ">Install<");
  const editor = screen({ manage: false });
  assertFalse(editor.includes(">Install<"));
  assertStringIncludes(editor, "Those who manage this space install plugins in it.");
  assertStringIncludes(screen({ problems: ["plugin.json: name"] }), "plugin.json: name");
  assertStringIncludes(screen({ problems: ["x"] }), "disabled");
  assertStringIncludes(screen({ state: "installing", made: 2 }), "2 of 7 parts are here.");
  const stopped = screen({ state: "installing", made: 2, problem: "It stopped." });
  assertStringIncludes(stopped, "It stopped.");
  assertStringIncludes(stopped, "Go on");
  assertFalse(
    screen({ state: "installing", problem: "It stopped.", manage: false }).includes("Go on"),
  );
  const installed = screen({
    ...THERE,
    adds: { ...shown().adds, agents: [{ name: "Rex", tools: [], id: "rex-2" }] },
    reaches: {
      ...shown().reaches,
      integrations: [{ ...shown().reaches.integrations[0], id: "srv" }],
    },
  });
  assertStringIncludes(installed, "Ask Rex");
  assertStringIncludes(installed, 'href="/?in=s1&amp;to=rex"');
  assertStringIncludes(installed, 'href="/agent/rex-2"');
  assertStringIncludes(installed, 'href="/space/s1?tab=tools&amp;item=srv"');
  assertFalse(installed.includes(">Install<"));
});

test("an installed one changes from its screen, by those who manage the space", () => {
  const newer = screen({ ...THERE, update: UPDATE });
  assertStringIncludes(newer, "Version 2.0.0 is here. You have 1.0.0.");
  assertStringIncludes(newer, ">Update<");
  assertStringIncludes(newer, ">Remove<");
  assertFalse(screen({ ...THERE, manage: false }).includes(">Remove<"));
  // Gone from the app, it can still go from here.
  assertStringIncludes(screen({ ...THERE, offered: false }), ">Remove<");
  const beside = screen({ ...THERE, offers: OFFERS });
  assertStringIncludes(beside, "What it&#x27;s for: yours");
  assertStringIncludes(beside, "reply.md: the plugin&#x27;s");
  assertStringIncludes(beside, "Bring it back");
  assertStringIncludes(screen({ state: "removing" }), "Go on");
});

test("the whole org's: what a space turns on, who changes the rest, and where it's on", () => {
  const ready = screen({ everywhere: true });
  assertStringIncludes(ready, "Ready to turn on here");
  assertStringIncludes(ready, ">Turn on here<");
  assertStringIncludes(
    screen({ everywhere: true, manage: false }),
    "The whole org has it. Those who manage this space turn it on here.",
  );
  assertStringIncludes(screen({ ...THERE, everywhere: true }), ">Turn off here<");
  // Nothing of it is the space's own: only the org changes it.
  const kept = screen({ ...THERE, everywhere: true, manage: false });
  assertStringIncludes(kept, "Its owners and admins change it.");
  assertFalse(kept.includes(">Turn off here<"));
  const org = screen(
    {
      ...THERE,
      everywhere: true,
      spaces: ["Kitchen", "Shop"],
      reaches: {
        ...shown().reaches,
        integrations: [{ ...shown().reaches.integrations[0], id: "srv" }],
      },
    },
    undefined,
    "*",
  );
  for (
    const words of [
      "On in Kitchen and Shop",
      ">Remove<",
      'href="/?to=rex"',
      'href="/org?tab=integrations&amp;item=srv"',
    ]
  ) assertStringIncludes(org, words);
});
