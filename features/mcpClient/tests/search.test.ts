// Search ranks any tool entries: nothing in it is MCP's.
import { assertEquals } from "@std/assert";
import { search, words } from "../lib/search.ts";

Deno.test("search: identifiers split into words", () => {
  assertEquals(words("createIssue create_issue"), ["create", "issue", "create", "issue"]);
});

Deno.test("search: ranks entries of any source by what they do", () => {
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
