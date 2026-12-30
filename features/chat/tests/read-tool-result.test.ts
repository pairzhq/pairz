/**
 * `read_tool_result` is offered to an agent only once one of its own results
 * in the conversation was cut: an agent with no tools still only answers, and
 * one whose results fit isn't told of a tool it can't use.
 */
import { assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import readToolResult from "../resources/tools/read_tool_result.ts";
import type { Thread } from "../collections/thread.ts";

type Offer = (agent: string, thread: Thread, ctx: unknown) => boolean;

/** A view's context whose `visible` query answers these messages, none of them summarized. */
const seeing = (messages: unknown[]) => ({
  db: { collection: () => ({ query: () => ({ value: messages }) }) },
  show: () => undefined,
});

const offer = readToolResult.offer as Offer;
const thread = { _id: "t" } as Thread;
/** A result as `kept` keeps it, cut: its start, and where its whole text is. */
const cut = `${"x".repeat(100)}\n[Cut: this result is 40000 characters, in file t:file.ab12, ` +
  `and these are the first 32000. read_tool_result with call "c1" and offset 32000 reads on.]`;
const step = (from: string, output: string) => ({
  _id: `${from}-${output.length}`,
  from,
  toolCalls: [{ id: "c1", name: "browser", input: {}, output }],
});

test("read_tool_result: not offered with nothing cut, nor for another agent's cut", () => {
  assertEquals(typeof offer, "function");
  assertEquals(offer("north", thread, seeing([])), false);
  assertEquals(offer("north", thread, seeing([step("north", "short")])), false);
  assertEquals(
    offer("north", thread, seeing([step("south", cut)])),
    false,
  );
});

test("read_tool_result: offered once one of the agent's own results here was cut", () => {
  assertEquals(
    offer("north", thread, seeing([step("north", cut)])),
    true,
  );
});

test("read_tool_result: a screenshot alone isn't a cut (its image is a file)", () => {
  const shot = JSON.stringify({
    mime: "image/png",
    dataUrl: "[file c1-1.png: image/png, 1.7 MB, id t:file.cd34]",
  });
  assertEquals(offer("north", thread, seeing([step("north", shot)])), false);
});
