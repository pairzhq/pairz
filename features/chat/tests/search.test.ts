// Search ranks any tool entries: nothing in it is MCP's.
import { assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import { search, words } from "../lib/search.ts";
import { planTools, searched } from "../lib/tool-search.ts";

test("search: identifiers split into words", () => {
  assertEquals(words("createIssue create_issue"), ["create", "issue", "create", "issue"]);
});

test("search: ranks entries of any source by what they do", () => {
  const entries = [
    { name: "send_message", description: "Sends a message to an agent.", source: "pairz" },
    {
      name: "refundPayment",
      description: "Returns money to a customer.",
      input: { properties: { charge_id: {} } },
      source: "stripe",
    },
    { name: "list_files", description: "Lists a directory.", source: "pairz" },
  ];
  assertEquals(search(entries, "give the customer their money back", 5).map((e) => e.name), [
    "refundPayment",
  ]);
  assertEquals(search(entries, "refund charge", 5)[0].source, "stripe");
  assertEquals(search(entries, "message an agent", 5)[0].name, "send_message");
  assertEquals(search(entries, "nothing like it", 5), []);
});

test("search: a name offered twice (web_search, from two features) is one tool, found once", () => {
  const web = (description: string) => ({
    name: "web_search",
    description,
    input: { type: "object" as const, properties: { query: { type: "string" as const } } },
  });
  const all = [
    web("Searches the web, on the computer."),
    web("Searches the web."),
    ...Array.from({ length: 20 }, (_, i) => ({
      name: `list_web_kind_${i}`,
      description: "Lists a kind of web page.",
      input: { type: "object" as const, properties: {} },
    })),
  ];
  const plan = planTools(all, 16);
  assertEquals([...plan.found!.keys()].filter((n) => n === "web_search").length, 1);
  assertEquals(plan.found!.get("web_search")!.description, "Searches the web, on the computer.");
  for (const query of ["search the web", "web", "web search"]) {
    const names = (JSON.parse(searched(plan.found!, { query, limit: 10 })) as { name: string }[])
      .map((h) => h.name);
    assertEquals(names.length, new Set(names).size, query);
  }
  // Under the threshold, offered once too.
  assertEquals(planTools(all.slice(0, 3), 16).offered.map((t) => t.name), [
    "web_search",
    "list_web_kind_0",
  ]);
});
