/**
 * Threads under a message on the web. By default (chats), a message an agent
 * asked from in a side thread says so, its replies beside the conversation,
 * and nothing offers to reply in a thread; on a side thread's own page, what
 * it inherited reads as said where it was, not as a side thread. With
 * channels (`threads.replies: "folded"`), the message says how many replies
 * and who wrote them, opening them beside it, and every message of the
 * channel offers "Reply in thread"; one said in a thread too says so. Which
 * thread is open is the address's (`?thread=`): one lane, its head the way
 * down to the thread, each step a link, a thread opened from it in its
 * place. Inside a thread, messages work as the channel's, and a nested
 * thread's replies are its own: never shown here, then gone. A thread's
 * agent's question waits for its turn's end, shown once. Opened as a page, a
 * thread is called by its name, says the way down to it and whether its
 * channel is archived, and isn't moved alone. It's renamed as any chat, and
 * titled before its first reply, which makes it. The
 * channel's "Threads" lists every one of its threads, nested ones with the
 * way down to them, latest first, each opening in the lane (on a thread's
 * page, as a page), taking turns there with the staff notes. In Portuguese
 * too.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import { act, isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { IconButton, LazyView, Menu, type MenuItem, setWords } from "../../../hosts/web/mod.ts";
import { wordsOf } from "../../../hosts/web/words.ts";
import { ptBR } from "../../../hosts/web/pt-br/mod.ts";
import { page as dom } from "../../../hosts/web/tests/page.ts";
import { test } from "../../../testing/mod.ts";
import { chatChannels } from "../../chat-channels/mod.ts";
import { chatChannelsPtBr } from "../../chat-channels-pt-br/mod.ts";
import { chatWeb } from "../web.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import { Composer } from "../lib/web/composer.tsx";
import { conversationView } from "../lib/web/conversation.tsx";
import { Header } from "../lib/web/header.tsx";
import { messageView } from "../lib/web/message.tsx";
import { notesOpen, setNotesOpen, setThreadsOpen } from "../lib/web/lane.ts";
import { WithNotes } from "../lib/web/notes-lane.tsx";
import { Over } from "../lib/web/over.tsx";
import { chatPaletteView } from "../lib/web/palette.tsx";
import { firstWords } from "../lib/web/plain.ts";
import {
  besideOf,
  hangs,
  openIn,
  RepliesButton,
  RepliesLane,
  repliesView,
  rootOf,
} from "../lib/web/replies.tsx";
import { threadsItem, ThreadsLane, threadsView } from "../lib/web/threads-lane.tsx";
import { threadsOf } from "../lib/threads.ts";
import { merge } from "../../../runtime/registry.ts";

const at = new Date().toISOString();
const html = (node: ReactNode) => renderToStaticMarkup(<>{node}</>);
const resourcesOf = (features: Parameters<typeof merge>[0]) =>
  merge(features, { elsewhere: true }).resources;

// deno-lint-ignore no-explicit-any
function viewCtx(hints: Record<string, unknown>): any {
  return {
    hints,
    resources: {},
    viewer: { name: "ana", label: "Ana" },
    call: () => Promise.resolve({}),
    show: () => null,
    db: {
      collection: () => ({
        query: () => ({ value: [] }),
        find: () => ({ value: [] }),
        findOne: () => ({ value: null }),
      }),
    },
  };
}

const asked: Message = {
  _id: "m1",
  thread: "c1",
  from: "lead",
  to: ["scout"],
  text: "Can you check?",
  subthread: "m1:sub",
  at,
} as Message;
const plain: Message = { _id: "m2", thread: "c1", from: "bob", to: [], text: "Hi", at } as Message;

test("threads fold only where an app says so: channels do, chats don't", () => {
  assertEquals(threadsOf({ resources: resourcesOf([chatWeb]) }).replies, "inline");
  assertEquals(threadsOf({ resources: resourcesOf([chatWeb, chatChannels]) }).replies, "folded");
});

test("by default, a side thread's ask says so, and nothing offers a thread", () => {
  const drawn = html(messageView(asked, viewCtx({ thread: "c1" })));
  assertStringIncludes(drawn, "Asked in a side thread");
  assert(!drawn.includes("msg-replies"), drawn);
  assert(!html(messageView(plain, viewCtx({ thread: "c1" }))).includes("Reply in thread"));
});

test("folded: how many replies and who, opening them; Reply in thread on the channel's messages", () => {
  const replies = { count: 3, at, who: ["Scout", "Ana"], writing: true };
  const drawn = html(messageView(asked, viewCtx({ thread: "c1", folded: true, replies })));
  assertStringIncludes(drawn, "msg-replies");
  assertStringIncludes(drawn, "3 replies");
  assertStringIncludes(drawn, "Scout, Ana");
  assertStringIncludes(drawn, "writing…");
  assert(!drawn.includes("Asked in a side thread"), drawn);
  // A thread with no replies yet still opens.
  const none = html(messageView(asked, viewCtx({ thread: "c1", folded: true })));
  assertStringIncludes(none, "msg-replies");
  // Every message of the channel offers one; one with a thread already, its replies instead.
  const offered = html(messageView(plain, viewCtx({ thread: "c1", folded: true, reply: true })));
  assertStringIncludes(offered, "Reply in thread");
  // Said in a thread, and here too: it says so.
  const copy = { ...plain, _id: "m3", to: [], also: "m2:sub" } as Message;
  assertStringIncludes(
    html(messageView(copy, viewCtx({ thread: "c1", folded: true }))),
    "Replied in a thread",
  );
});

test("what an agent sent up to itself is its own, once, with the way to its thread", () => {
  const up = {
    ...plain,
    _id: "m4",
    from: "scout",
    to: ["scout"],
    text: "Prices (from Lead): done.",
    replyTo: "m1",
    also: "m1:sub",
    hops: 2,
  } as Message;
  const drawn = html(messageView(up, viewCtx({ thread: "c1", folded: true })));
  assertStringIncludes(drawn, "Prices (from Lead): done.");
  assertStringIncludes(drawn, "Replied in a thread");
  assert(!drawn.includes("msg-to"), drawn);
});

test("a thread under a message is its subthread, nothing else", () => {
  assertEquals(rootOf("m1:sub"), "m1");
  assertEquals(rootOf("c1"), undefined);
  assert(hangs({ _id: "m1:sub", fork: true, parent: { thread: "c1", message: "m1" } }));
  assert(!hangs({ _id: "f1", fork: true, parent: { thread: "c1", message: "m1" } }));
  assert(!hangs({ _id: "c1" }));
});

test("in Portuguese", () => {
  setWords(wordsOf([ptBR, chatWeb, chatChannels, chatChannelsPtBr]));
  try {
    const replies = { count: 2, at, who: ["Scout"], writing: false };
    assertStringIncludes(
      html(messageView(asked, viewCtx({ thread: "c1", folded: true, replies }))),
      "2 respostas",
    );
    assertStringIncludes(
      html(messageView(plain, viewCtx({ thread: "c1", folded: true, reply: true }))),
      "Responder na conversa",
    );
    // A thread inside another: the way down to it, and "also" sent to the one it's in.
    const nested = { in: "s1", name: "Pode ver os números", nested: true, beside: "/thread/c1" };
    const lane = html(
      repliesView({ _id: "r1" }, world({}, nested, { ...CHANNELS, conversation: {} }).ctx),
    );
    assertStringIncludes(lane, "Enviar também em “Pode ver os números”");
    const head = html(
      RepliesLane({ page: "/thread/c1", open: "r1:sub", name: "#lançamento", steps: [] }),
    );
    assertStringIncludes(head, 'aria-label="Onde esta conversa está"');
    // Every thread in the channel, listed: none yet.
    const list = ThreadsLane({ chat: "c1", space: "s1", name: "#lançamento" });
    assertStringIncludes(html(list), 'aria-label="Fechar as conversas"');
    const none = html(threadsView({ _id: "c1" }, world({ recent: [] }, { in: "s1" }).ctx));
    assertStringIncludes(none, "Nenhuma conversa ainda");
  } finally {
    setWords({});
  }
});

// A channel, #launch, with a thread under Maya's question, and a thread under a reply in it.
const CHATS = resourcesOf([chatWeb]);
const CHANNELS = resourcesOf([chatWeb, chatChannels]);
/** Without what other front ends put over where you type: a page drawn whole, on a server. */
const QUIET = { ...CHANNELS, conversation: {} };
const SPACE = { _id: "s1", name: "Launch", kind: "shared" };
const TEAM = {
  here: ["maya"],
  default: ["maya"],
  agents: { maya: { name: "Maya", icon: "🦊" }, scout: { name: "Scout" } },
};
const said = (id: string, thread: string, more: Partial<Message> = {}) =>
  ({ _id: id, thread, in: "s1", from: "ana", to: [], at, ...more }) as Message;
const CHANNEL = { _id: "c1", in: ["s1"], title: "launch", channel: true, agents: ["maya"], at };
const M1 = said("m1", "c1", {
  from: "maya",
  turn: "t1",
  text: "Can you check the **numbers** for the third quarter launch plan?",
  subthread: "m1:sub",
});
const R1 = said("r1", "m1:sub", {
  text: "Which ones? The budget or the headcount numbers",
  subthread: "r1:sub",
});
const R2 = said("r2", "m1:sub", { from: "maya", turn: "t2", text: "Both, please" });
const N1 = said("n1", "r1:sub", { from: "maya", turn: "t3", text: "Budget first" });
const C0 = said("c0", "c1", { from: "bob", text: "Morning all" });
const THREADS: Record<string, unknown> = {
  c1: CHANNEL,
  "m1:sub": {
    _id: "m1:sub",
    in: ["s1"],
    fork: true,
    parent: { thread: "c1", message: "m1" },
    agents: ["maya"],
    messages: 2,
    at,
  },
  "r1:sub": {
    _id: "r1:sub",
    in: ["s1"],
    fork: true,
    parent: { thread: "m1:sub", message: "r1" },
    agents: ["maya"],
    messages: 1,
    at,
  },
};
/** What the `conversation` query answers, folded (each thread's own, after what it hangs from). */
const FOLDED: Record<string, Message[]> = {
  c1: [C0, M1],
  "m1:sub": [C0, M1, R1, R2],
  "r1:sub": [C0, M1, R1, N1],
};

type World = {
  threads?: Record<string, unknown>;
  messages?: Message[];
  /** By thread: what `conversation` answers (folded, or not: inline). */
  conversation?: Record<string, Message[]>;
  live?: { _id: string; thread: string; agent: string; at: string }[];
  recent?: unknown[];
};

/** A View context over a world of fake documents, noting what's asked and shown, and how. */
// deno-lint-ignore no-explicit-any
function world(w: World, hints: Record<string, unknown> = {}, resources: any = CHANNELS) {
  const threads = w.threads ?? THREADS;
  const messages = w.messages ?? [C0, M1, R1, R2, N1];
  const asked: [string, string, Record<string, unknown>][] = [];
  const shown: [string, Message & { thread: string }, Record<string, unknown>][] = [];
  const within = (filter: Record<string, { $in?: string[] }>, doc: Record<string, unknown>) =>
    Object.entries(filter).every(([key, value]) =>
      !value?.$in || value.$in.includes(doc[key] as string)
    );
  const ctx = {
    name: "test",
    hints,
    resources,
    viewer: { name: "ana", label: "Ana" },
    call: () => Promise.resolve({}),
    emit: () => Promise.resolve(),
    show: (view: string, item: never, given: Record<string, unknown> = {}) => {
      shown.push([view, item, given]);
      return null;
    },
    db: {
      collection: (name: string) => ({
        findOne: (filter: { _id: string }) => ({
          value: name === "thread"
            ? threads[filter._id] ?? null
            : name === "message"
            ? messages.find((m) => m._id === filter._id) ?? null
            : name === "space"
            ? SPACE
            : null,
        }),
        find: (filter: Record<string, { $in?: string[] }>) => ({
          value: name === "live"
            ? (w.live ?? []).filter((l) => within(filter, l))
            : name === "thread"
            ? Object.values(threads).filter((t) => within(filter, t as Record<string, unknown>))
            : name === "message"
            ? messages.filter((m) => within(filter, m))
            : name === "space"
            ? [SPACE]
            : [],
        }),
        query: (query: string, params: Record<string, unknown>) => {
          asked.push([name, query, params]);
          return {
            value: name === "message"
              ? query === "conversation"
                ? (w.conversation ?? FOLDED)[params.thread as string] ?? []
                : []
              : name === "thread"
              ? query === "agents" ? TEAM : query === "recent" ? w.recent ?? [] : undefined
              : undefined,
          };
        },
      }),
    },
  };
  // deno-lint-ignore no-explicit-any
  return { ctx: ctx as any, asked, shown };
}

/** The hints each message was shown with, by its id. */
const hintsOf = (shown: ReturnType<typeof world>["shown"]) =>
  Object.fromEntries(
    shown.filter(([view]) => view === "web.message").map(([, m, hints]) => [m._id, hints]),
  );

/** Every element of `type` in what was drawn, however deep in its children (not inside components). */
function elements(node: unknown, type: unknown): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap((n) => elements(n, type));
  if (!isValidElement(node)) return [];
  const el = node as ReactElement<Record<string, unknown>>;
  const inside = elements(el.props.children, type);
  return el.type === type ? [el, ...inside] : inside;
}

/** Where `go()` went, while `run` ran (no page here: the address is noted, not followed). */
function went(run: () => void): string[] {
  const paths: string[] = [];
  const g = globalThis as unknown as { location?: unknown };
  const before = g.location;
  g.location = { assign: (path: string) => paths.push(path) };
  try {
    run();
  } finally {
    g.location = before;
  }
  return paths;
}

const PAGE = "/thread/c1?in=s1";

test("inside a thread, messages work as the channel's; a nested thread's replies never show here", () => {
  const { ctx, asked, shown } = world(
    {
      live: [
        { _id: "l1", thread: "m1:sub", agent: "maya", at },
        { _id: "l2", thread: "r1:sub", agent: "maya", at },
      ],
    },
    { in: "s1", name: "#launch", beside: PAGE },
    QUIET,
  );
  html(repliesView({ _id: "m1" }, ctx));
  // Read folded: a nested thread's messages aren't fetched, to be dropped once they land.
  assert(
    asked.some(([c, q, p]) =>
      c === "message" && q === "conversation" && p.thread === "m1:sub" && p.folded === true
    ),
  );
  const hints = hintsOf(shown);
  assertEquals(Object.keys(hints), ["m1", "r1", "r2"]);
  // The message it hangs from: first, its channel's, saying nothing of this thread.
  assertEquals([hints.m1.thread, hints.m1.hung, hints.m1.folded], ["c1", true, undefined]);
  // Its own: Reply in thread, their threads' replies, opening beside the channel.
  assertEquals([hints.r2.thread, hints.r2.folded, hints.r2.reply], ["m1:sub", true, true]);
  assertEquals(hints.r2.beside, PAGE);
  // What's written in the nested thread shows under its message, as writing, not here.
  assertEquals(shown.filter(([view]) => view === "web.live").map(([, l]) => l.thread), ["m1:sub"]);
  assertEquals(hints.r1.replies, {
    count: 1,
    at,
    who: ["Maya"],
    writing: true,
  });
  const drawn = (m: Message) => html(messageView(m, viewCtx(hints[m._id])));
  assertStringIncludes(drawn(R2), "Reply in thread");
  assertStringIncludes(drawn(R1), "1 reply");
  for (const word of ["msg-replies", "Asked in a side thread", "Reply in thread"]) {
    assert(!drawn(M1).includes(word), word);
  }
});

test("a thread opens beside its channel by the address, or as a page from a thread's page", () => {
  const { ctx, shown } = world({}, { in: "s1", name: "#launch", beside: PAGE });
  repliesView({ _id: "m1" }, ctx);
  const hints = hintsOf(shown);
  const reply = elements(messageView(R2, viewCtx(hints.r2)), IconButton)
    .find((b) => b.props.label === "Reply in thread")!;
  assertEquals(went(() => (reply.props.onClick as () => void)()), [
    "/thread/c1?in=s1&thread=r2%3Asub",
  ]);
  const replies = elements(messageView(R1, viewCtx(hints.r1)), RepliesButton)[0];
  assertEquals(went(() => (replies.props.open as () => void)()), [
    "/thread/c1?in=s1&thread=r1%3Asub",
  ]);
  // On a thread's own page (nothing beside), a thread opened from it is a page of its own.
  const { beside: _, ...paged } = hints.r1;
  const there = elements(messageView(R1, viewCtx(paged)), RepliesButton)[0];
  assertEquals(went(() => (there.props.open as () => void)()), ["/thread/r1%3Asub?in=s1"]);
  // The address: which thread is open, and the conversation's with one open, or none.
  assertEquals(openIn({ thread: "m1:sub" }), "m1:sub");
  assertEquals(openIn({ thread: "c1" }), undefined);
  assertEquals(openIn(undefined), undefined);
  assertEquals(besideOf(PAGE, "m1:sub"), "/thread/c1?in=s1&thread=m1%3Asub");
  assertEquals(besideOf("/thread/c1?in=s1&thread=m1%3Asub"), PAGE);
  assertEquals(besideOf("/thread/c1"), "/thread/c1");
});

test("the address's thread opens in one lane, headed by the way down to it, each step a link", () => {
  const { ctx } = world({}, { in: "s1", query: { thread: "r1:sub" } }, QUIET);
  const page = conversationView({ _id: "c1" }, ctx);
  const aside = elements(page, WithNotes)[0].props.aside as Record<string, unknown>;
  assertEquals(aside, {
    page: PAGE,
    in: "s1",
    name: "#launch",
    open: "r1:sub",
    steps: [
      { thread: "m1:sub", name: "Can you check the numbers for the…" },
      { thread: "r1:sub", name: "Which ones? The budget or the…" },
    ],
  });
  const drawn = html(page);
  assertStringIncludes(drawn, 'class="notes-lane thread-lane"');
  // The channel closes the lane; the thread above opens there; the one open is where you are.
  assertStringIncludes(drawn, `<a href="${PAGE}">#launch</a>`);
  assertStringIncludes(
    drawn,
    '<a href="/thread/c1?in=s1&amp;thread=m1%3Asub">Can you check the numbers for the…</a>',
  );
  assertStringIncludes(drawn, '<span aria-current="page">Which ones? The budget or the…</span>');
  // Opened as a page, still.
  assertStringIncludes(drawn, 'href="/thread/r1%3Asub?in=s1"');
  // The lane has the thread's menu, and the thread, sending "also" to the thread it's in.
  const lane = RepliesLane({ ...aside, space: aside.in } as never);
  const [menu, there] = elements(lane, LazyView);
  assertEquals([menu.props.kind, menu.props.item], ["chat.thread-menu", { _id: "r1:sub" }]);
  assertEquals(there.props.item, { _id: "r1" });
  assertEquals(there.props.hints, {
    in: "s1",
    name: "Can you check the numbers for the…",
    nested: true,
    beside: PAGE,
  });
  // Another conversation's thread, or none, opens nothing.
  const elsewhere = world(
    {
      messages: [said("x1", "c2", { text: "Elsewhere" })],
    },
    { in: "s1", query: { thread: "x1:sub" } },
    QUIET,
  );
  const other = elements(conversationView({ _id: "c1" }, elsewhere.ctx), WithNotes)[0];
  assertEquals((other.props.aside as { open?: string }).open, undefined);
  const closed = html(conversationView({ _id: "c1" }, world({}, { in: "s1" }, QUIET).ctx));
  assert(!closed.includes('class="notes-lane thread-lane"'));
});

test("before its first reply, the lane shows the message as everywhere: its agent by name", () => {
  const { ctx, shown } = world(
    { threads: { c1: CHANNEL } },
    { in: "s1", name: "#launch", beside: PAGE },
  );
  const drawn = html(repliesView({ _id: "m1" }, ctx));
  const hints = hintsOf(shown);
  assertEquals(Object.keys(hints), ["m1"]);
  assertEquals((hints.m1.who as Record<string, unknown>).maya, { name: "Maya", icon: "🦊" });
  assertEquals(hints.m1.hung, true);
  assertStringIncludes(drawn, "Also send to #launch");
});

test("a thread is titled before its first reply, which makes it; then from the lane's menu", async () => {
  const calls: unknown[][] = [];
  const call = (...c: unknown[]) => Promise.resolve(void calls.push(c));
  const at = { in: "s1", name: "#launch", beside: PAGE };
  /** Where one types a title, and what sending a reply says, in the lane. */
  const lane = (threads: World["threads"]) => {
    const { ctx } = world({ threads }, at);
    const view = repliesView({ _id: "r2" }, { ...ctx, call });
    const [composer] = elements(view, Composer);
    return { props: composer.props, note: html(composer.props.note as ReactNode) };
  };
  const fresh = lane({ c1: CHANNEL });
  assertStringIncludes(fresh.note, 'placeholder="Title (optional)"');
  await dom(async (render) => {
    await render(fresh.props.note as ReactNode);
    const input = document.querySelector<HTMLInputElement>(".thread-title input")!;
    await act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), "value")!.set!
        .call(input, "  Budget questions ");
      // deno-lint-ignore no-window no-window-prefix
      input.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  });
  const reply = fresh.props.send as (text: string, files: []) => Promise<void>;
  await reply("Which ones?", []);
  assertEquals(calls, [["chat.send", {
    thread: "r2:sub",
    text: "Which ones?",
    under: "r2",
    title: "Budget questions",
  }]]);
  // Made, it shows by its title under its message, and is renamed from its menu: no field there.
  const made = { ...THREADS, "r2:sub": { ...THREADS["r1:sub"] as Thread, _id: "r2:sub" } };
  assert(!lane(made).note.includes("Title"));
  const button = html(
    <RepliesButton
      replies={{ title: "Budget questions", count: 2, who: ["Maya"], writing: false }}
      open={() => {}}
    />,
  );
  assertStringIncludes(button, '<b class="msg-replies-title">Budget questions</b><b>2 replies</b>');
});

test("folded, a thread's agent's question waits for its turn's end, and shows once", () => {
  const live = [{ _id: "l1", thread: "m1:sub", agent: "scout", at }];
  const page = conversationView({ _id: "c1" }, world({ live }, { in: "s1" }).ctx);
  const over = elements(page, Over)[0].props;
  // Scout works in the thread: what it asks waits, though it's not working in the channel.
  assertEquals([over.live, over.side], [["scout"], ["m1:sub"]]);
  assertEquals(elements(page, Composer)[0].props.working, []);
  // With that thread open beside it, what's asked there shows in its lane alone.
  const open = world({ live }, { in: "s1", query: { thread: "m1:sub" } }).ctx;
  assertEquals(elements(conversationView({ _id: "c1" }, open), Over)[0].props.side, []);
});

test("a thread's page: called by its name, the way down, its channel archived; renamed, not moved", () => {
  const archived = { ...THREADS, c1: { ...CHANNEL, archived: at } };
  const drawn = html(
    conversationView({ _id: "r1:sub" }, world({ threads: archived }, {}, QUIET).ctx),
  );
  assertStringIncludes(drawn, '<h1 title="Which ones? The budget or the headcount numbers">');
  assertStringIncludes(drawn, `<a href="${PAGE}">#launch</a>`);
  assertStringIncludes(
    drawn,
    '<a href="/thread/m1%3Asub?in=s1">Can you check the numbers for the…</a>',
  );
  assertStringIncludes(drawn, "This chat is archived");
  assertStringIncludes(drawn, "Restore");
  // Beside its channel, the channel's page says so, over both.
  const lane = world({ threads: archived }, { in: "s1", query: { thread: "m1:sub" } }, QUIET);
  const beside = html(conversationView({ _id: "c1" }, lane.ctx));
  assertStringIncludes(beside, 'class="notes-lane thread-lane"');
  assertStringIncludes(beside, "This chat is archived");
  // Its menu renames it, has who answers there and its channel's threads, and nothing to move.
  const [page] = elements(conversationView({ _id: "r1:sub" }, world({}, {}, QUIET).ctx), Header);
  const inMenu = elements(Header(page.props as never), Menu)[0].props.items as MenuItem[];
  assertEquals(inMenu.map((i) => i.label), [
    "Rename…",
    "Default responder: Maya…",
    "Threads",
    "Details",
  ]);
  assert(
    !html(conversationView({ _id: "m1:sub" }, world({}, {}, QUIET).ctx)).includes("is archived"),
  );
  // Before its first reply, the page is there too: the message, where the thread will be.
  const unmade = world({ threads: { c1: CHANNEL } }, {}, QUIET);
  const first = html(conversationView({ _id: "m1:sub" }, unmade.ctx));
  assertStringIncludes(
    first,
    '<h1 title="Can you check the numbers for the third quarter launch plan?">',
  );
  assertEquals(Object.keys(hintsOf(unmade.shown)), ["m1"]);
  // There's nothing to rename yet.
  const [fresh] = elements(conversationView({ _id: "m1:sub" }, unmade.ctx), Header);
  assertEquals(fresh.props.made, false);
  const header = Header({
    title: "Which ones?",
    thread: "r1:sub",
    people: [],
    hangs: true,
    made: false,
    call: () => Promise.resolve({} as never),
    archive: { archived: false, latest: "n1" },
  });
  const items = (elements(header, Menu)[0].props.items as MenuItem[]).map((i) => i.label);
  assertEquals(items, ["Archive"]);
  const palette = world({ recent: [] }, { page: { kind: "thread", id: "m1:sub" } });
  const keys = (chatPaletteView({}, palette.ctx) ?? []).flatMap((g) => g.items.map((i) => i.key));
  assert(keys.includes("chat:rename-this") && !keys.includes("chat:move"), keys.join());
  // Inline (chats'), a side thread's page isn't moved either.
  const inline = world({}, {}, { ...CHATS, conversation: {} });
  const chat = elements(conversationView({ _id: "m1:sub" }, inline.ctx), Header)[0];
  assertEquals(chat.props.hangs, true);
});

test("inline, a side thread's page: what it inherited isn't a side thread; its own replies are", () => {
  const conversation = { "m1:sub": [C0, M1, R1], c1: [C0, M1, R1] };
  const { ctx, shown } = world({ conversation }, {}, { ...CHATS, conversation: {} });
  conversationView({ _id: "m1:sub" }, ctx);
  const hints = hintsOf(shown);
  assertEquals([hints.c0.thread, hints.m1.thread, hints.r1.thread], ["c1", "c1", "m1:sub"]);
  assertEquals(hints.m1.hung, true);
  for (const m of [C0, M1]) {
    assert(!html(messageView(m, viewCtx(hints[m._id]))).includes("side thread"), m._id);
  }
  // On the channel's page, the side thread's replies say so.
  const channel = world({ conversation }, {}, { ...CHATS, conversation: {} });
  conversationView({ _id: "c1" }, channel.ctx);
  const there = hintsOf(channel.shown);
  assertEquals(there.r1.thread, "c1");
  assertStringIncludes(html(messageView(R1, viewCtx(there.r1))), "side thread");
});

test("a thread is called by the first words of the message it hangs from", () => {
  assertEquals(firstWords("Short"), "Short");
  assertEquals(
    firstWords("Can you check the **numbers** for the third quarter?"),
    "Can you check the numbers for the…",
  );
  assertEquals(firstWords("x".repeat(50), 10), "xxxxxxxxx…");
  assertEquals(firstWords(""), "");
});

// What `thread.recent` with `under` answers for #launch: every thread at any depth, latest first.
const later = (minutes: number) => new Date(Date.parse(at) + minutes * 60_000).toISOString();
const LISTED = [
  {
    ...THREADS["r1:sub"] as object,
    at: later(2),
    root: R1.text,
    path: [{ thread: "m1:sub", root: M1.text }],
  },
  {
    _id: "c0:sub",
    in: ["s1"],
    fork: true,
    parent: { thread: "c1", message: "c0" },
    title: "Standup notes",
    messages: 3,
    at: later(1),
    root: C0.text,
    path: [],
  },
  { ...THREADS["m1:sub"] as object, root: M1.text, path: [] },
];

test("Threads lists every thread in a channel, nested ones with the way down, latest first", () => {
  const { ctx, asked } = world({ recent: LISTED }, { in: "s1", beside: PAGE });
  const drawn = html(threadsView({ _id: "c1" }, ctx));
  assertEquals(asked.filter(([name]) => name === "thread"), [
    ["thread", "recent", { under: "c1", limit: 100 }],
  ]);
  const rows = ["r1%3Asub", "c0%3Asub", "m1%3Asub"]
    .map((id) => drawn.indexOf(`class="threads-row" href="${PAGE}&amp;thread=${id}"`));
  assert(rows.every((i, n) => i > (rows[n - 1] ?? -1)), rows.join());
  // Called by its title, else the first words of the message it hangs from; inside another, the way down.
  assertStringIncludes(
    drawn,
    '<span>Can you check the numbers…</span></span><b class="threads-name">Which ones? The budget or the headcount numbers</b>',
  );
  assertStringIncludes(drawn, '<b class="threads-name">Standup notes</b>');
  assertStringIncludes(drawn, "1 reply");
  assertStringIncludes(drawn, "3 replies");
  // On a thread's page (nothing beside), each opens as a page.
  const paged = html(threadsView({ _id: "c1" }, world({ recent: LISTED }, { in: "s1" }).ctx));
  assertStringIncludes(paged, 'class="threads-row" href="/thread/r1%3Asub?in=s1"');
  // None yet: what makes one.
  const none = html(threadsView({ _id: "c1" }, world({ recent: [] }, { in: "s1" }).ctx));
  assertStringIncludes(none, "No threads yet");
  assert(!none.includes('class="threads-row"'));
});

test("a channel's Threads opens the list in the lane, its rows opening threads there by the address", async () => {
  const page = conversationView({ _id: "c1" }, world({}, { in: "s1" }, QUIET).ctx);
  assertEquals(elements(page, Header)[0].props.threads, { chat: "c1", who: "ana" });
  const listing = { chat: "c1", in: "s1", beside: PAGE, name: "#launch" };
  assertEquals(elements(page, WithNotes)[0].props.threads, listing);
  // The list, shown in the lane, reads only there: the channel's threads, opening beside it.
  const lane = ThreadsLane({ chat: "c1", space: "s1", beside: PAGE, name: "#launch" });
  assertEquals(elements(lane, LazyView)[0].props.kind, "chat.threads");
  assertEquals(elements(lane, LazyView)[0].props.item, { _id: "c1" });
  assertEquals(elements(lane, LazyView)[0].props.hints, { in: "s1", beside: PAGE });
  // A row's address opens its thread in the lane, over the list: Threads puts it away for the list.
  const over = conversationView(
    { _id: "c1" },
    world({}, { in: "s1", query: { thread: "r1:sub" } }, QUIET).ctx,
  );
  assertEquals((elements(over, WithNotes)[0].props.aside as { open?: string }).open, "r1:sub");
  assertEquals((elements(over, Header)[0].props.threads as { leave?: string }).leave, PAGE);
  // On a thread's page, its channel's threads, opening as pages; in a chat, no list.
  const thread = conversationView({ _id: "r1:sub" }, world({}, {}, QUIET).ctx);
  assertEquals(elements(thread, Header)[0].props.threads, { chat: "c1", who: "ana" });
  assertEquals(elements(thread, WithNotes)[0].props.threads, {
    chat: "c1",
    in: "s1",
    name: "#launch",
  });
  const chat = conversationView(
    { _id: "c1" },
    world({}, { in: "s1" }, { ...CHATS, conversation: {} }).ctx,
  );
  assertEquals(elements(chat, Header)[0].props.threads, undefined);
  // Chosen in the header's menu: the list opens in the lane, the staff notes making way, and closes; they take turns.
  await dom(async (render) => {
    const choose = (leave?: string) => threadsItem({ chat: "c1", who: "ana", leave }).onSelect!();
    const shown = () => !!document.querySelector(".thread-lane");
    const click = (el: HTMLElement) => act(() => el.click());
    try {
      setNotesOpen("ana", true);
      await render(<WithNotes who="ana" threads={listing}>The channel</WithNotes>);
      assertEquals(shown(), false);
      await act(() => choose());
      assertEquals(shown(), true);
      assertEquals(notesOpen("ana"), false);
      await click(document.querySelector<HTMLElement>(".thread-lane .thread-close")!);
      assertEquals(shown(), false);
      await act(() => choose());
      assertEquals(shown(), true);
      await act(() => choose());
      assertEquals(shown(), false);
      await act(() => choose());
      await act(() => setNotesOpen("ana", true));
      assertEquals(shown(), false);
      // With a thread open beside the channel, the list takes its place.
      assertEquals(went(() => act(() => choose(PAGE))), [PAGE]);
      assertEquals(shown(), true);
    } finally {
      await act(() => {
        setThreadsOpen("c1", false);
        setNotesOpen("ana", false);
      });
    }
  });
});
