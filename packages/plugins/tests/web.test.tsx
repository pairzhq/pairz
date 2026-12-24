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
import type { Listed, Shown } from "../contract.ts";
import { chargeSaid, counted, formulaSaid } from "../features/plugins/lib/web/said.ts";
import { PluginList, PluginScreen } from "../features/plugins/lib/web/plugins.tsx";
import { Choices } from "../features/plugins/lib/web/start.tsx";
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
  ...more,
});

const nothing = () => {};
const never = () => new Promise<never>(() => {});
const html = (node: ReactNode) =>
  renderToStaticMarkup(<>{node}</>).replace(/<svg[\s\S]*?<\/svg>/g, "")
    // Classes aren't words.
    .replace(/pairz-avatar-agent/g, "");
const screen = (more: Partial<Shown> = {}, refused?: string) =>
  html(
    <PluginScreen
      shown={shown(more)}
      space="s1"
      onInstall={nothing}
      onGoOn={nothing}
      {...(refused ? { refused } : {})}
    />,
  );
const THERE = {
  state: "installed" as const,
  made: 7,
  start: "Go.",
  answers: { id: "rex", name: "Rex" },
};

test("with every word replaced, plugins show no English of their own", () => {
  const restore = setWords(pseudoWords("plugins"));
  try {
    const all = [
      html(<PluginList plugins={[listed]} records={[]} />),
      html(<PluginList plugins={[]} records={[]} />),
      html(
        <PluginList
          plugins={[{ ...listed, state: "installing" }, {
            ...listed,
            plugin: "b",
            state: "removing",
          }]}
          records={[{ plugin: "reviews", problem: "X" }]}
        />,
      ),
      screen(),
      screen({ manage: false }),
      screen({ problems: ["X"] }),
      screen({ state: "installing", made: 2 }),
      screen({ state: "installing", made: 2 }, "X"),
      screen(THERE),
      screen({ offered: false, state: "installed" }),
      screen({ charges: [], reaches: { integrations: [], tools: [], agents: [] } }),
      screen({ ...THERE, everywhere: true }),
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
    all.forEach((markup, i) => assertEquals(englishLeft(markup, "plugins"), [], `output ${i}`));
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
