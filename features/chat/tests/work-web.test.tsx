/**
 * An agent's work, folded (Compass M1.1): a turn's steps don't each take a
 * row. A turn that answered shows its answer with "Show work" over it; one
 * still going shows one "Working…" row where its first step was; what it
 * sent people stays a message of its own; and opened, the steps show as
 * they always did.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import { messageView } from "../lib/web/message.tsx";
import { foldWork, took } from "../lib/web/work.ts";
import type { Message } from "../collections/message.ts";

const t0 = Date.parse("2026-12-17T03:00:00Z");
const at = (s: number) => new Date(t0 + s * 1000).toISOString();
const step = (id: string, turn: string, s: number, tool = "web_search"): Message =>
  ({
    _id: id,
    thread: "t1",
    from: "north",
    to: [],
    private: true,
    turn,
    at: at(s),
    toolCalls: [{ id: `${id}:c`, name: tool, input: { q: "x" }, output: "found" }],
  }) as unknown as Message;
const said = (id: string, from: string, s: number, more: Partial<Message> = {}): Message =>
  ({ _id: id, thread: "t1", from, to: [], at: at(s), text: `${id} says`, ...more }) as Message;

test("a turn that answered: its steps fold into its answer, with how many and how long", () => {
  // Its answer is `<turn>:reply`; what it sent mid-turn carries its turn too, and isn't it.
  const messages = [
    said("ask", "ana", 0, { to: ["north"] }),
    step("s1", "r1", 2),
    step("s2", "r1", 10),
    said("r1:1:0", "north", 12, { to: ["ana"], turn: "r1" }),
    step("s3", "r1", 30),
    said("r1:reply", "north", 42, { to: ["ana"], turn: "r1", replyTo: "ask" }),
  ];
  const { shown, work } = foldWork(messages);
  // What shows: the ask, the message sent to Ana mid-turn, and the answer; no step rows.
  assertEquals(shown.map((m) => m._id), ["ask", "r1:1:0", "r1:reply"]);
  assertEquals(Object.keys(work), ["r1:reply"]);
  const answer = work["r1:reply"];
  assertEquals(answer.steps.map((m) => m._id), ["s1", "s2", "s3"]);
  assertEquals([answer.ms, answer.answered, answer.running], [40_000, true, false]);
});

test("a turn still going: one row where its first step was, working; stopped, it says its steps", () => {
  const messages = [said("ask", "ana", 0), step("s1", "r2", 2), step("s2", "r2", 9)];
  const going = foldWork(messages, [{ agent: "north", thread: "t1" }]);
  assertEquals(going.shown.map((m) => m._id), ["ask", "s1"]);
  assertEquals([going.work.s1.steps.length, going.work.s1.running, going.work.s1.answered], [
    2,
    true,
    false,
  ]);
  // Its agent is writing elsewhere, or not at all: not running.
  assertEquals(foldWork(messages, [{ agent: "north", thread: "t2" }]).work.s1.running, false);
  assertEquals(foldWork(messages).work.s1.running, false);
});

test("two turns, and two agents, fold apart; a conversation without steps is as it was", () => {
  const messages = [
    step("a1", "r1", 1),
    said("r1:reply", "north", 5, { turn: "r1" }),
    { ...step("b1", "r9", 6), from: "south" } as Message,
    step("c1", "r2", 7),
    // Another agent's message with north's turn id: not north's answer.
    said("x", "south", 8, { turn: "r2" }),
    said("r2:reply", "north", 9, { turn: "r2" }),
  ];
  const { shown, work } = foldWork(messages);
  assertEquals(shown.map((m) => m._id), ["r1:reply", "b1", "x", "r2:reply"]);
  assertEquals(work["r1:reply"].steps.map((m) => m._id), ["a1"]);
  assertEquals(work["r2:reply"].steps.map((m) => m._id), ["c1"]);
  assertEquals(work.b1.answered, false);
  const plain = [said("p", "ana", 0), said("q", "north", 1, { turn: "r1" })];
  assertEquals(foldWork(plain), { shown: plain, work: {} });
});

test("how long, in a few characters", () => {
  assertEquals([took(400), took(40_000), took(185_000), took(3_900_000), took(7_200_000)], [
    "0 s",
    "40 s",
    "3 min",
    "1 h 5 min",
    "2 h",
  ]);
});

/** A View context showing one message (agents: north), with hints. */
const contextOf = (hints: Record<string, unknown>) => ({
  hints: { thread: "t1", who: { north: { name: "North" } }, ...hints },
  resources: {},
  viewer: { name: "ana" },
  call: () => Promise.resolve(),
  show: () => null,
  db: {
    collection: () => ({
      findOne: () => ({ value: undefined }),
      find: () => ({ value: [] }),
      query: () => ({ value: undefined }),
    }),
  },
});
const page = (m: Message, hints: Record<string, unknown>) =>
  renderToStaticMarkup(<>{messageView(m, contextOf(hints) as never)}</>);

test("on the page: the answer, with 'Show work' over it; opened, each step as before", () => {
  const messages = [step("s1", "r1", 0, "clock"), step("s2", "r1", 40, "roll_dice")];
  const answer = said("r1:reply", "north", 40, { turn: "r1", to: ["ana"] });
  const { work } = foldWork([...messages, answer]);
  const html = page(answer, { work: work["r1:reply"] });
  assertStringIncludes(html, "Show work (2 steps, 40 s)");
  assertStringIncludes(html, "r1:reply says");
  // The steps are inside the fold, each as Steps shows it.
  assertStringIncludes(html, "clock");
  assertStringIncludes(html, "roll_dice");
  assert(html.indexOf("Show work") < html.indexOf("r1:reply says"));
});

test("on the page: a turn going on is one 'Working…' row; stopped, 'Work (n steps, …)'", () => {
  const messages = [step("s1", "r2", 0), step("s2", "r2", 5), step("s3", "r2", 65)];
  const going = foldWork(messages, [{ agent: "north", thread: "t1" }]).work.s1;
  assertStringIncludes(page(messages[0], { work: going }), "Working… (step 3)");
  const stopped = foldWork(messages).work.s1;
  assertStringIncludes(page(messages[0], { work: stopped }), "Work (3 steps, 1 min)");
  // A step shown without a fold (no hint) is as it was: its calls in a line.
  assertStringIncludes(page(messages[0], {}), "Used");
});

test("on the page: a step whose tool has a View of its own shows it in the fold, shown in the message's body", () => {
  // As the runtime holds a View to it: another View is shown in its body, never later as React
  // draws what it returned (that threw, and the page went blank, on Compass's computer steps).
  let returned = false;
  const ctx = {
    ...contextOf({}),
    resources: { toolViews: { computer_run: "computer.step" } },
    show: (view: string, call: { _id: string }) => {
      if (returned) throw new Error(`ctx.show("${view}") was called after the View returned`);
      return <span className="own-view">{view}:{call._id}</span>;
    },
  };
  const messages = [step("s1", "r1", 0, "computer_run"), step("s2", "r1", 5, "clock")];
  const answer = said("r1:reply", "north", 9, { turn: "r1", to: ["ana"] });
  const { work } = foldWork([...messages, answer]);
  const tree = messageView(answer, {
    ...ctx,
    hints: { ...ctx.hints, work: work["r1:reply"] },
  } as never);
  returned = true;
  const html = renderToStaticMarkup(<>{tree}</>);
  assertStringIncludes(html, "computer.step:s1:c");
  // The step with no View of its own is shown as data, as before.
  assertStringIncludes(html, "clock");
});
