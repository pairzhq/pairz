/**
 * Routines that events start, on the web: a space's list and a routine's page
 * say what starts each, what it does, why something else paused it, what
 * didn't start and what waits; a run again is about the same document; and
 * every new word is the app's to change.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ViewContext } from "../../../runtime/mod.ts";
import { setWords } from "../../../hosts/web/mod.ts";
import { englishLeft, pseudoWords } from "../../../testing/words.ts";
import { test } from "../../../testing/mod.ts";
import { messageView } from "../../chat/lib/web/message.tsx";
import type { ListedRoutine, RoutineRun } from "../contract.ts";
import { routinesView } from "../lib/web/list.tsx";
import { routineFormView } from "../lib/web/new.tsx";
import { routineView } from "../lib/web/page.tsx";
import { SchedulePicker } from "../lib/web/picker.tsx";
import { picking } from "../lib/web/routines.ts";

const at = "2026-11-02T09:00:00.000Z";
const starts = [{ type: "card.updated", title: "A card changes" }];

const routine = (more: Partial<ListedRoutine>): ListedRoutine => ({
  _id: "r1",
  in: ["s1"],
  name: "Check",
  schedule: { kind: "event", on: ["card.updated"], where: { "doc.column": "done" } },
  post: "card",
  by: "ana",
  at,
  editable: true,
  left: false,
  ...more,
});
const run = (more: Partial<RoutineRun>): RoutineRun => ({
  _id: crypto.randomUUID(),
  routine: "r1",
  in: "s1",
  at,
  outcome: "done",
  event: "card.updated",
  about: { collection: "card", id: "c1" },
  thread: "t1",
  ...more,
});

const draw = (
  view: (item: { _id?: string }, ctx: ViewContext<ReactNode>) => ReactNode,
  item: string,
  routines: ListedRoutine[],
  runs: RoutineRun[] = [],
  hints: Record<string, unknown> = {},
) => {
  const answers: Record<string, unknown> = {
    list: routines,
    starts,
    runs,
    agents: { here: ["lead"], default: ["lead"], agents: { lead: { name: "Lead" } } },
    reached: [{ _id: "s1", name: "Launch", kind: "space", can: ["read", "write", "manage"] }],
    names: {},
    seeing: { all: false, managed: [] },
    places: [],
  };
  const ctx = {
    db: {
      collection: () => ({
        query: (name: string) => ({ status: "ready", value: answers[name] ?? {} }),
        findOne: ({ _id }: { _id: string }) => ({
          status: "ready",
          value: routines.find((r) => r._id === _id) ?? null,
        }),
        find: () => ({ status: "ready", value: [] }),
      }),
    },
    resources: {},
    name: "routine",
    viewer: { name: "ana", kind: "person" },
    hints,
    show: () => null,
    call: () => Promise.resolve({}),
    emit: () => Promise.resolve(),
  } as unknown as ViewContext<ReactNode>;
  return renderToStaticMarkup(<>{view({ _id: item }, ctx)}</>)
    .replace(/<style[\s\S]*?<\/style>/g, "").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
};

const tooled = routine({
  tool: { name: "record", input: { site: "{card.site}" } },
  paused: at,
  pausedFor: "Its column was removed.",
  last: { at, outcome: "waiting", thread: "t1" },
});
const runner = routine({ _id: "r2", name: "Then", routine: "r1", post: "same" });

test("a routine's page says what starts it, what it uses, and why it's paused", () => {
  const html = draw(routineView, "r1", [tooled, runner], [
    run({ outcome: "waiting" }),
    run({ output: "Recorded it" }),
    run({ outcome: "refused", times: 3, thread: undefined, about: undefined, event: undefined }),
    run({ outcome: "failed", error: "the printer is off" }),
    run({ event: undefined, about: undefined }),
  ]);
  for (
    const said of [
      "When: A card changes (only those that match)",
      '"doc.column": "done"',
      '"site": "{card.site}"',
      "Its column was removed.",
      "Waiting on a yes",
      "Recorded it",
      "Didn't start, 3 times",
      "the printer is off",
      "started by: A card changes",
      "started by another routine",
      "In one chat for each that starts it",
    ]
  ) assertStringIncludes(html, said);
  // It runs about something: again, never "now".
  assert(!html.includes("Run now"));
  assertEquals(html.split('aria-label="Run again"').length - 1, 3);
  // Another it runs, by its name.
  assertStringIncludes(draw(routineView, "r2", [tooled, runner]), 'href="/routine/r1">Check</a>');
  assertStringIncludes(draw(routineView, "r2", [runner]), "a routine that's gone");
});

test("a space's list, and the form", () => {
  const html = draw(routinesView, "s1", [tooled, runner]);
  assertStringIncludes(html, "uses record");
  assertStringIncludes(html, "runs another routine");
  assert(!html.includes("Not set to run"));
  const form = draw(routineFormView, "", [tooled], [], { in: "s1" });
  assertStringIncludes(form, "Use a tool");
  const editing = draw(routineView, "r2", [tooled, runner], [], { query: { edit: "1" } });
  assertStringIncludes(editing, "When something happens");
  assertStringIncludes(editing, "A card changes");
  // Its posts are the other's: it has none of its own to choose.
  assert(!editing.includes("One chat for each"));
  assertStringIncludes(editing, '<option value="r1" selected="">Check</option>');
  const asking = routine({ _id: "r3", text: "Look at {card.title}", agent: "lead" });
  const asked = draw(routineView, "r3", [asking], [], { query: { edit: "1" } });
  assertStringIncludes(asked, "One chat for each");
  assertStringIncludes(asked, "{doc.title} is filled in from what started it.");
});

test("a tool a routine called shows in its chat as its person's, by the routine", () => {
  const ctx = {
    db: { collection: () => ({ query: () => ({ status: "ready", value: { bob: "Bob" } }) }) },
    resources: {},
    name: "message",
    viewer: { name: "ana", kind: "person" },
    hints: { thread: "t1" },
    show: () => null,
    call: () => Promise.resolve({}),
  } as unknown as ViewContext<ReactNode>;
  const html = renderToStaticMarkup(
    <>
      {messageView({
        _id: "m1",
        thread: "t1",
        from: "bob",
        to: [],
        private: true,
        via: { kind: "routine", name: "Check", path: "/routine/r1" },
        toolCalls: [{ id: "c1", name: "record", input: { site: "x" }, output: "Recorded it" }],
        at,
      }, ctx)}
    </>,
  );
  assertStringIncludes(html, "Routine: Check");
  assertStringIncludes(html, "Recorded it");
  assert(!html.includes("/agent/bob"));
});

test("every new word is the app's to say", () => {
  const back = setWords(pseudoWords("routines"));
  try {
    const all = [
      draw(routineView, "r1", [tooled, runner], [
        run({ outcome: "waiting" }),
        run({ outcome: "running" }),
        run({}),
        run({ outcome: "refused", times: 3 }),
        run({ event: undefined }),
      ]),
      draw(routineView, "r2", [tooled, runner], [], { query: { edit: "1" } }),
      draw(routinesView, "s1", [tooled, runner]),
    ];
    // The page's older words are English in the code: "Runs", "Routines" and "Paused" among them.
    const left = englishLeft(all.join(), "routines")
      .filter((word) => !/^routines\.(tab|runs|routineLabel|pausedFor):/.test(word));
    assertEquals(left, []);
  } finally {
    back();
  }
});

test("the picker offers the app's events by its own words for them", () => {
  const restore = setWords({ "text.A card changes": "Um card muda" });
  try {
    const { schedule } = routine({});
    const drawn = renderToStaticMarkup(
      <SchedulePicker value={picking("UTC", schedule)} starts={starts} onChange={() => {}} />,
    );
    assertStringIncludes(drawn, "Um card muda");
    assert(!drawn.includes("A card changes"));
  } finally {
    restore();
  }
});
