/**
 * The default responder on the web: a conversation's menu says who it is, and
 * its choices are what it's in says, each agent there, or no agent. And what
 * people said to you: a line in the sidebar until their conversation opens.
 */
import { assertEquals, assertStringIncludes } from "@std/assert";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "../../../testing/mod.ts";
import type { PaletteItem } from "../../../hosts/web/mod.ts";
import { page as dom } from "../../../hosts/web/tests/page.ts";
import type { Thread } from "../collections/thread.ts";
import { waitingRailView, waitingView } from "../lib/web/asking.tsx";
import { threadMenuView } from "../lib/web/replies.tsx";
import { responderItem, responderView } from "../lib/web/responder.tsx";
import { Seen } from "../lib/web/seen.tsx";

const agents = { maya: { name: "Maya" }, scout: { name: "Scout" } };

/** A page where `thread` is, `above` answering in what it's in, and what's called from it. */
function world(thread: Partial<Thread>, above: string[], here = above) {
  const calls: unknown[] = [];
  const asked: unknown[] = [];
  const ctx = {
    resources: {},
    call: (name: string, input: unknown) => Promise.resolve(void calls.push([name, input])),
    db: {
      collection: () => ({
        findOne: () => ({ value: { _id: "t1", in: ["s1"], ...thread } }),
        query: (_: string, input: { thread?: string }) => {
          asked.push(input);
          const own = input.thread === "t1" ? here : above;
          return { value: { here: Object.keys(agents), default: own, agents } };
        },
      }),
    },
    // deno-lint-ignore no-explicit-any
  } as any;
  return { ctx, calls, asked };
}
const choices = (thread: Partial<Thread>, above: string[]) => {
  const w = world(thread, above);
  const items = (responderView({ _id: "t1" }, w.ctx) ?? []).flatMap((g) => g.items);
  return { ...w, items, said: items.map((i: PaletteItem) => [i.label, i.description]) };
};

test("a channel's choices: as its space, each agent there, or no agent; the one now says so", async () => {
  const { said, items, calls } = choices({}, ["maya"]);
  assertEquals(said, [
    ["Same as the space (Maya)", "Now"],
    ["Maya", undefined],
    ["Scout", undefined],
    ["No agent", "Agents answer only when @named"],
  ]);
  for (const item of items) await item.run?.({} as never);
  assertEquals(calls, [
    ["chat.answering", { thread: "t1" }],
    ["chat.answering", { thread: "t1", agents: ["maya"] }],
    ["chat.answering", { thread: "t1", agents: ["scout"] }],
    ["chat.answering", { thread: "t1", agents: [] }],
  ]);
  // Its own chosen, in a space where no agent answers; then none of its own.
  assertEquals(choices({ agents: ["scout"] }, []).said.slice(0, 3), [
    ["Same as the space (No agent)", undefined],
    ["Maya", undefined],
    ["Scout", "Now"],
  ]);
  assertEquals(choices({ agents: [] }, ["maya"]).said.at(-1), ["No agent", "Now"]);
});

test("a thread's choices: as what it hangs from, which it asks about", () => {
  const { said, asked } = choices({
    _id: "m1:sub",
    fork: true,
    parent: { thread: "c1", message: "m1" },
  }, [
    "scout",
  ]);
  assertEquals(said[0], ["Same as where it is (Scout)", "Now"]);
  assertEquals(asked, [{ in: "s1", thread: "c1" }]);
});

test("the menu says who answers now, or no agent; a thread has one of its own", () => {
  assertEquals(responderItem("t1", ["Maya"]).label, "Default responder: Maya…");
  assertEquals(responderItem("t1", []).label, "Default responder: No agent…");
  const menu = (threadMenuView({ _id: "t1" }, world({}, ["maya"], ["scout"]).ctx) as {
    props: { items: { label: string }[] };
  }).props;
  assertEquals(menu.items.map((i) => i.label), ["Rename…", "Default responder: Scout…"]);
});

const at = "2026-12-28T10:00:00.000Z";
const sidebar = (path: string) => {
  const mentions = [
    { _id: "m1:ana", owner: "ana", message: "m1", thread: "c1", from: "bob", at },
    { _id: "m2:ana", owner: "ana", message: "m2", thread: "c1", from: "bob", at },
    { _id: "m9:ana", owner: "ana", message: "m9", thread: "c9", from: "bob", at },
  ];
  const kept: Record<string, unknown[]> = {
    mention: mentions,
    message: [{ _id: "m1", from: "bob", text: "@ana can you **look**?", at }],
    thread: [{ _id: "c1", in: ["s1"] }],
  };
  const ctx = {
    resources: { names: { people: { collection: "person" } } },
    hints: { path },
    db: {
      collection: (name: string) => ({
        find: () => ({ value: kept[name] }),
        query: () => ({ value: name === "person" ? { bob: "Bob" } : [] }),
      }),
    },
    // deno-lint-ignore no-explicit-any
  } as any;
  const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);
  return [html(waitingView({}, ctx)), html(waitingRailView({}, ctx))];
};

test("in the sidebar: who wrote to you, once a conversation, going to it; not the one open, nor gone", () => {
  const [list, rail] = sidebar("/");
  assertStringIncludes(list, "Bob mentioned you");
  assertStringIncludes(list, "@ana can you look?");
  assertStringIncludes(list, 'href="/thread/c1?in=s1"');
  assertStringIncludes(list, 'aria-label="2 messages to you"');
  assertEquals(list.split("<li").length - 1, 1);
  assertStringIncludes(rail, 'aria-label="Bob mentioned you"');
  assertEquals(sidebar("/thread/c1"), ["", ""]);
});

test("opening the conversation says so, again for each new message to you", () =>
  dom(async (render) => {
    const calls: unknown[] = [];
    const call = (name: string, input: unknown) => Promise.resolve(void calls.push([name, input]));
    const seen = (latest: string) => <Seen thread="c1" latest={latest} call={call as never} />;
    await render(seen("m1:ana"));
    await render(seen("m1:ana"));
    assertEquals(calls, [["chat.seen", { thread: "c1" }]]);
    await render(seen("m2:ana"));
    assertEquals(calls.length, 2);
  }));
