/**
 * `read_tool_result` is offered to an agent only once one of its own results
 * in the conversation was cut: an agent with no tools still only answers, and
 * one whose results fit isn't told of a tool it can't use.
 */
import { assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import { RESULTS } from "../../models/contract.ts";
import { readToolResult } from "../chat/resources/results.ts";
import type { Thread } from "../chat/collections/thread.ts";

type Offer = (agent: string, thread: Thread, ctx: unknown) => boolean;

/** A view's context whose `visible` query answers these messages. */
const seeing = (messages: unknown[]) => ({
  db: { collection: () => ({ query: () => ({ value: messages }) }) },
});

const offer = readToolResult.offer as Offer;
const thread = { _id: "t" } as Thread;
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
    offer("north", thread, seeing([step("south", "x".repeat(RESULTS.chars + 1))])),
    false,
  );
});

test("read_tool_result: offered once one of the agent's own results here was cut", () => {
  assertEquals(
    offer("north", thread, seeing([step("north", "x".repeat(RESULTS.chars + 1))])),
    true,
  );
});

test("read_tool_result: a screenshot alone isn't a cut (its image goes as a file)", () => {
  const shot = JSON.stringify({
    mime: "image/png",
    dataUrl: `data:image/png;base64,${"A".repeat(RESULTS.chars * 4)}`,
  });
  assertEquals(offer("north", thread, seeing([step("north", shot)])), false);
});
