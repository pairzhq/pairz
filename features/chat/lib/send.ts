/**
 * `send_message`: checking a call and building what it writes (`chat.post` writes it), and the
 * tool as agents see it.
 */
import { type Context, principalOf, type Resources } from "../../../runtime/mod.ts";
import type { LlmTool } from "../../models/contract.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import {
  audience,
  beyond,
  listOf,
  nameOf,
  namesFor,
  outsideOf,
  sees,
} from "../../spaces/contract.ts";
import { agentsNamed, now, type Roster, rosterOf, type Seated, SEND } from "./agents.ts";
import {
  chatOf,
  chatOfId,
  isSubthread,
  madeAt,
  placeIn,
  seenAt,
  spaceAt,
  subthreadOf,
} from "./chat-of.ts";
import { respondersIn } from "./responders.ts";
import { gist } from "./conversations.ts";
import { previewOf, type Refused } from "./share.ts";
import { type Agent, DELEGATED, LONGEST_TITLE, settingsOf, type Turn } from "./types.ts";

/**
 * Whether a message waits for its reply, as the agent asked (`waitForReply`;
 * `expectReply`, its old name, still works). Stored as `expectReply: false`.
 */
const waitOf = (input: Record<string, unknown>): boolean | undefined =>
  input.mode === "notify"
    ? false
    : input.mode === "await"
    ? true
    : (input.waitForReply ?? input.expectReply) as boolean | undefined;

/** Sent elsewhere: how its result comes back. `waitForReply: false` is notify, as everywhere. */
const callOf = (input: Record<string, unknown>): "await" | "notify" =>
  waitOf(input) === false ? "notify" : "await";

/** Where a message may go in its conversation (`in`). */
const PLACES = ["thread", "subthread", "new_thread"] as const;

/** What the agent calls the thread its message opens (`title`); none when it doesn't say. */
const titleOf = (input: Record<string, unknown>) =>
  typeof input.title === "string" ? gist(input.title, LONGEST_TITLE) : "";

/** Why a title goes with no message but one that opens a thread. */
const TITLED = "title is for a thread your message opens. Leave it out; rename_conversation " +
  "changes the title of one that's there.";

/** What a send says of how its result comes back. */
const RECEIPT = {
  await: "; you'll have the reply before you continue.",
  notify: ". Your turn goes on: its reply comes while you work, or starts your next turn here.",
  /** Said in another thread: it goes on there. */
  apart: ". It goes on there: you don't wait for it, and nothing comes back here unless someone " +
    "there sends it.",
};

/**
 * Whether a message after `hops` agent messages in a row may still go to an agent (the app's
 * `maxHops`): past it, `chat.post` refuses it, and says so (`limitOf`).
 */
export const limitReached = (ctx: { resources: Resources }, hops: number) => {
  const { maxHops } = settingsOf(ctx);
  return maxHops !== undefined && hops > maxHops;
};

/** What a message refused at the hop limit says. */
const limitOf = (ctx: { resources: Resources }) =>
  `this conversation reached its limit of ${settingsOf(ctx).maxHops} agent messages in a row.`;

export type Send = {
  output: string;
  message?: Message & { hops: number };
  /** Said in the thread its subthread hangs from too (`also`): there, it goes to whom it's to. */
  copy?: Message & { hops: number };
  thread?: Thread;
  /**
   * The chat it's said in, when that's another conversation than the turn's
   * (`chatOf`): archived, it comes back with it.
   */
  chat?: string;
  /** How its result comes back (to its run: see lib/delivery.ts): absent, it's only a message. */
  mode?: "await" | "notify";
  /** It goes to another space: trusted code writes it, once its person may. */
  across?: true;
  /**
   * Not sent: it would go where not everyone reaches what this work may read
   * (a share, see share.ts), until the person it's done for says yes to there.
   */
  share?: Refused;
};

/**
 * Whether what's sent elsewhere goes beyond this work's bound, there (`to`:
 * a space, or a chat, `thread:<id>`), and isn't approved yet: the share it
 * waits on, with what it says. Trusted code writes it there, so the rules
 * don't ask: this does, as they would of the agent's own write.
 */
async function beyondHere(
  ctx: Context,
  to: string,
  text: string,
  approved: string[],
): Promise<Send | undefined> {
  const wider = await beyond(ctx, to);
  if (!wider || approved.includes(wider.to)) return undefined;
  const preview = previewOf({ text });
  return {
    output: `Not sent: that would show ${wider.named} what this conversation may draw on, and ` +
      "the person you work for has to say yes first.",
    share: { to: wider.to, named: wider.named, ...(preview ? { preview } : {}) },
  };
}

/**
 * Hands work to an agent of another space, in a new chat there that its members
 * see, for the same person, who must be able to write there. The sender need
 * not work there; and it may be who answers there, which is other work than
 * this, in another chat. The answer comes back to the chat it was sent from
 * (`back`).
 */
async function handOver(
  ctx: Context,
  t: Turn,
  step: string,
  id: string,
  input: Record<string, unknown>,
  space: string,
  where: string | undefined,
  approved: string[],
  limited: boolean,
): Promise<Send> {
  const fail = (why: string) => ({ output: `Not sent: ${why}` });
  const principal = principalOf(ctx.actor);
  if (!principal) return fail("you aren't working for anyone who could send this there.");
  // Whether its person may write there, wherever they are: the agent itself works here only.
  const as = ctx.as({ ...principal, in: undefined });
  // (What all spaces see, only who runs the org starts.)
  const verb = spaceAt(space) ? "write" : "manage";
  const can = await as.call<{ can: boolean }>("space.can", { space, verb })
    .then((r) => r.can, () => false);
  if (!can) {
    return fail(
      verb === "write"
        ? `the person you work for can't write in the space "${space}".`
        : "the person you work for can't start what every space there sees.",
    );
  }
  const roster = await rosterOf(as, space);
  const to = String(input.to ?? "") || roster.default[0];
  if (!to) return fail(unnamed(roster));
  if (!roster.here.includes(to)) {
    return fail(`nobody called "${to}" answers there. You can message: ${roster.here.join(", ")}.`);
  }
  if (limited) return fail(limitOf(ctx));
  const text = String(input.text ?? "");
  if (!text) return fail("the message is empty.");
  // Its members would read it: what this work may read beyond them, its person says yes to first.
  const waits = await beyondHere(ctx, space, [titleOf(input), text].join("\n"), approved);
  if (waits) return waits;
  const at = now();
  const fresh = `${id}:thread`;
  const seen = await seenAt(ctx, space);
  const chat = `/thread/${encodeURIComponent(fresh)}?in=${encodeURIComponent(space)}`;
  // Each end says which space the other is.
  const { called, from } = ends(as, t, where);
  return {
    output: `Sent to ${to} in a new chat in that space (${chat})${RECEIPT[callOf(input)]}`,
    across: true,
    mode: callOf(input),
    message: {
      _id: id,
      thread: fresh,
      in: placeIn({ _id: fresh, ...seen }),
      from: t.agent,
      to: [to],
      text,
      hops: t.hops + 1,
      via: { kind: DELEGATED, name: (await called(where)).slice(0, 120), path: from },
      back: { thread: t.thread, ...(where ? { in: where } : {}), from: await called(space) },
      at,
    },
    thread: {
      _id: fresh,
      title: titleOf(input) ||
        (text.length > 80 ? `${text.slice(0, 80).replace(/\s+\S*$/, "")}…` : text),
      parent: { thread: t.thread, message: step },
      agents: [to],
      ...seen,
      at,
    },
  };
}

/**
 * Sends to a chat that's there already (`thread`): another of this space's, or
 * one in another space, for the same person, who must be able to write there.
 * Who answers is the agent named, if it answers there, else the chat's own;
 * the answer comes back to the chat it was sent from (`back`), as a hand-over's
 * does, and the message there says where it came from.
 */
async function toChat(
  ctx: Context,
  t: Turn,
  id: string,
  input: Record<string, unknown>,
  thread: string,
  where: string | undefined,
  approved: string[],
  limited: boolean,
): Promise<Send> {
  const fail = (why: string) => ({ output: `Not sent: ${why}` });
  if (titleOf(input)) return fail(TITLED);
  const principal = principalOf(ctx.actor);
  if (!principal) return fail("you aren't working for anyone who could write there.");
  // The chat as its person reaches it, wherever they are: the agent may work here only.
  const as = ctx.as({ ...principal, in: undefined });
  const chat = await as.db.collection<Thread>("thread").findOne({ _id: thread });
  if (!chat) return fail(`there's no chat "${thread}" the person you work for can read.`);
  const space = typeof input.space === "string" ? input.space : undefined;
  const place = placeIn(chat);
  if (space && chat.in && !sees(await listOf(place!, ctx.as()), space)) {
    return fail(
      spaceAt(place)
        ? `that chat is in another space ("${place}"), not "${space}".`
        : `"${space}" doesn't see that chat.`,
    );
  }
  if (place) {
    const can = await as.call<{ can: boolean }>("space.can", { space: place, verb: "write" })
      .then((r) => r.can, () => false);
    if (!can) {
      return fail(
        `the person you work for can't write in that chat${spaceAt(place) ? "'s space" : ""}.`,
      );
    }
  }
  const roster = await rosterOf(as, place);
  const to = String(input.to ?? "") || (await respondersIn(as, chat, roster))[0];
  if (!to) return fail(unnamed(roster));
  if (to === t.agent && place === where) return fail("you can't message yourself here.");
  if (!roster.open && !roster.here.includes(to)) {
    return fail(`nobody called "${to}" answers there. You can message: ${roster.here.join(", ")}.`);
  }
  if (limited) return fail(limitOf(ctx));
  const text = String(input.text ?? "");
  if (!text) return fail("the message is empty.");
  // Whoever reads that chat would read it: beyond what they reach, its person says yes first.
  const waits = await beyondHere(ctx, `thread:${thread}`, text, approved);
  if (waits) return waits;
  const { called, from } = ends(as, t, where);
  const title = chat.title ? `"${chat.title.slice(0, 80)}"` : "that chat";
  return {
    output: `Sent to ${to} in ${title} (/thread/${encodeURIComponent(thread)}${
      spaceAt(place) ? `?in=${encodeURIComponent(place!)}` : ""
    })${RECEIPT[callOf(input)]}`,
    across: true,
    mode: callOf(input),
    chat: await chatOf(ctx.as().db, chat),
    message: {
      _id: id,
      thread,
      ...(place ? { in: place } : {}),
      from: t.agent,
      to: [to],
      text,
      hops: t.hops + 1,
      via: { kind: DELEGATED, name: (await called(where)).slice(0, 120), path: from },
      back: { thread: t.thread, ...(where ? { in: where } : {}), from: await called(place) },
      at: now(),
    },
  };
}

/** What a refusal says, for its agent to read; anything else goes on. */
const refusedOr = (error: unknown): string => {
  const { code, message } = error as { code?: string; message: string };
  if (code !== "forbidden") throw error;
  return message;
};

/** Why a message naming nobody has nobody to go to: no agent there, or none that answers unasked. */
const unnamed = ({ here }: Roster) =>
  here.length
    ? `no agent answers there unless it's named: say who it's \`to\`. You can message: ${
      here.join(", ")
    }.`
    : "no agent answers there.";

/** What each end of a message sent elsewhere calls the other: a space's name, and the chat's path. */
function ends(as: Context, t: Turn, where?: string) {
  const spaces = as.db.collection<{ name?: string; kind?: string }>("space");
  const called = async (id?: string) => {
    if (id && !spaceAt(id)) return (await audience(as, id)).named;
    const found = id ? await spaces.findOne({ _id: id }) : null;
    return found?.kind === "personal" ? "Personal" : found?.name ?? "another space";
  };
  const from = `/thread/${encodeURIComponent(t.thread)}${
    spaceAt(where) ? `?in=${encodeURIComponent(where!)}` : ""
  }`;
  return { called, from };
}

/** Whom a message is for, as the agent said it: one name, or several (a list), each once. */
const recipientsOf = (to: unknown): string[] => [
  ...new Set(
    (Array.isArray(to) ? to : [to]).map((name) => String(name ?? "").trim()).filter(Boolean),
  ),
];

/**
 * Checks a `send_message` call and builds what it writes; nothing is written yet. `limited`: the
 * hop limit is reached, so it goes to no agent.
 */
export const prepare = async (
  ctx: Context,
  t: Turn,
  step: string,
  id: string,
  input: Record<string, unknown>,
  /** Who answers where the thread is: only they are messaged as agents (any, when it's open). */
  here: () => Promise<Seated>,
  known: () => Promise<Set<string>>,
  /** Where the turn's thread is (its place): what it writes goes there too. */
  where?: string,
  /** Where its person said yes to this call going, beyond what this work's bound shows. */
  approved: string[] = [],
  limited = false,
  /** The chat the turn's thread belongs to (lib/chat-of.ts): its subthreads are said in as here. */
  home?: string,
): Promise<Send> => {
  const asked = recipientsOf(input.to);
  // A chat that's there already, other than this one, or another space: one agent at a time. A
  // subthread of this chat is here, though: it goes there as in this conversation.
  const chat = typeof input.thread === "string" && input.thread.trim() ? input.thread : undefined;
  const into = chat && chat !== t.thread
    ? await subthreadHere(ctx, chat, t.thread, home)
    : undefined;
  const space = typeof input.space === "string" ? input.space : undefined;
  const elsewhere = (chat && chat !== t.thread && !into) || (space && space !== where);
  // Elsewhere it would go as its person, who reaches what an agent from outside doesn't.
  if (elsewhere && outsideOf(ctx.actor)) {
    return { output: "Not sent: an agent from outside works in this conversation only." };
  }
  if (elsewhere && asked.length > 1) {
    return { output: "Not sent: to another chat or space, send to one agent at a time." };
  }
  const one = { ...input, to: asked[0] };
  if (chat && chat !== t.thread && !into) {
    return await toChat(ctx, t, id, one, chat, where, approved, limited);
  }
  if (space && space !== where) {
    return await handOver(ctx, t, step, id, one, space, where, approved, limited);
  }
  if (space && !asked.length) return { output: "Not sent: you're working in that space already." };
  const team = await here();
  const unknown = asked.filter((name) => !team.agents[name]);
  const agents = team.open && unknown.length
    ? { ...team.agents, ...await agentsNamed(ctx, unknown) }
    : team.agents;
  const text = String(input.text ?? "");
  // Into a subthread that's there already, wherever `in` says.
  const place = into ? "thread" : (input.in ?? "thread") as typeof PLACES[number];
  const fail = (why: string) => ({ output: `Not sent: ${why}` });
  if (!PLACES.includes(place)) {
    return fail(
      `in is ${PLACES.join(", ")}. From a subthread, also: true says it in the thread it hangs ` +
        "from too.",
    );
  }
  if (!text) return fail("the message is empty.");
  const title = titleOf(input);
  if (title && place === "thread") return fail(TITLED);
  // Said here, and in the thread this subthread hangs from.
  const also = input.also === true;
  const up = also && !into && place === "thread" ? await hungFrom(ctx, t.thread) : undefined;
  if (also && !up) {
    return fail(
      "also is for what you say in the subthread you're in, to say it in the thread it hangs " +
        "from too. Leave it out.",
    );
  }
  // To itself in another thread of this conversation: a subthread, or the thread one hangs from.
  // Here, it would only answer itself.
  if (asked.includes(t.agent) && !up && (place === "thread" || place === "new_thread") && !into) {
    return fail(
      "you can't message yourself here. To have yourself work on something beside this, " +
        "send it to yourself in a subthread (in: subthread, or a subthread's id as thread).",
    );
  }
  const others = Object.keys(agents).filter((n) => n !== t.agent);
  let to = asked;
  let called = asked.map((name) => name === t.agent ? "yourself" : name).join(", ");
  if (asked.length > 1) {
    // Several at once: agents, as listed. A person gets a message of their own.
    const not = asked.filter((name) => !agents[name]);
    if (not.length) {
      return fail(
        `several at once go to agents only, and ${not.map((n) => `"${n}"`).join(", ")} ` +
          `${not.length > 1 ? "aren't agents" : "isn't an agent"} here. Agents: ${
            others.join(", ")
          }.`,
      );
    }
  } else if (!agents[asked[0] ?? ""]) {
    // A person goes by their name or their id; left out, it's the one person in this chat.
    const found = await whom(ctx, [...await known()], asked[0] ?? "");
    if ("why" in found) {
      return fail(`${found.why} You can message: ${[...others, ...found.names].join(", ")}.`);
    }
    to = [found.id];
    called = found.name;
  }
  const agent = !!agents[to[0]];
  if (agent && limited) return fail(limitOf(ctx));
  const at = now();
  const inSpace = where ? { in: where } : {};
  // Only what's said here comes back here.
  const inHere = place === "thread" && !into && !up;
  // A person in this chat answers here, when they're back: what they say starts the agent's next
  // turn, with this chat before it. Word to them goes on unless the agent asks to wait; an
  // agent's reply is waited for unless told not to.
  const inChat = !agent && inHere;
  const waiting = inHere && (inChat ? waitOf(input) === true : waitOf(input) !== false);
  const base = {
    _id: id,
    ...inSpace,
    from: t.agent,
    to,
    text,
    hops: t.hops + 1,
    ...(waiting ? {} : { expectReply: false }),
    at,
  };
  const mode = waiting ? "await" as const : "notify" as const;
  if (inChat && !waiting) {
    return {
      output: `Sent to ${called}; your turn goes on. If you need their answer, ask in your ` +
        "answer: what they say then starts your next turn.",
      message: { ...base, thread: t.thread },
    };
  }
  if (up) {
    return {
      output: `Said here, and to ${called} in the thread this subthread hangs from, where they ` +
        "answer.",
      message: { ...base, thread: t.thread, up: true },
      copy: {
        ...base,
        _id: `${id}:also`,
        thread: up.thread,
        also: t.thread,
        // To who wrote the message this subthread hangs from, it's a reply to it.
        ...(up.from && to.includes(up.from) ? { replyTo: up.message } : {}),
      },
    };
  }
  if (into) {
    return {
      output: `Sent to ${called} in subthread ${into}${RECEIPT.apart}`,
      message: { ...base, thread: into },
      mode,
    };
  }
  if (place === "subthread") {
    const sub = subthreadOf(id);
    return {
      output: `Sent to ${called} in a new subthread, ${sub}${RECEIPT.apart}`,
      message: { ...base, thread: t.thread, subthread: sub },
      mode,
      // A fork: whoever is messaged there sees this conversation up to the message.
      thread: {
        _id: sub,
        ...(title ? { title } : {}),
        parent: { thread: t.thread, message: id },
        fork: true,
        // With a person, the agent who asked is there: what they reply there, it answers.
        agents: agent ? to : [t.agent],
        ...(where ? { in: [where] } : {}),
        at,
      },
    };
  }
  if (place === "new_thread") {
    const fresh = `${id}:thread`;
    const seen = await madeAt(ctx, where, text).catch(refusedOr);
    if (typeof seen === "string") return fail(seen);
    return {
      output: `Sent to ${called} in a new thread${RECEIPT.apart}`,
      message: {
        ...base,
        thread: fresh,
        ...(where ? { in: placeIn({ _id: fresh, ...seen }) } : {}),
      },
      mode,
      // Starts from the message alone, and records the step that started it.
      thread: {
        _id: fresh,
        title: title || text.slice(0, 80),
        parent: { thread: t.thread, message: step },
        ...(agent ? { agents: to } : {}),
        ...seen,
        at,
      },
    };
  }
  const waits = !waiting
    ? RECEIPT.notify
    : to.length > 1
    ? "; you'll have every reply before you continue."
    : RECEIPT.await;
  return { output: `Sent to ${called}${waits}`, message: { ...base, thread: t.thread }, mode };
};

/**
 * `id`, when it's a subthread of the chat the turn's thread belongs to (`chat`, as the turn worked
 * it out; else read): said in as here. Read as the system, as `chatOf` reads.
 */
async function subthreadHere(
  ctx: Context,
  id: string,
  thread: string,
  chat?: string,
): Promise<string | undefined> {
  const system = ctx.as().db;
  const found = await system.collection<Thread>("thread").findOne({ _id: id });
  if (!found || !isSubthread(found)) return undefined;
  const [theirs, ours] = await Promise.all([
    chatOf(system, found),
    chat ?? chatOfId(system, thread),
  ]);
  return theirs === ours ? id : undefined;
}

/** The message the subthread `thread` hangs from, whose it is and where; none for another thread. */
async function hungFrom(
  ctx: Context,
  thread: string,
): Promise<{ thread: string; message: string; from?: string } | undefined> {
  const found = await ctx.db.collection<Thread>("thread").findOne({ _id: thread });
  if (!found || !isSubthread(found)) return undefined;
  const { thread: above, message } = found.parent!;
  const root = await ctx.db.collection<Message>("message").findOne({ _id: message });
  return { thread: above, message: message!, ...(root ? { from: root.from } : {}) };
}

/** A name or an id, the same however it's spaced or capitalized (and without a leading `@`). */
const plain = (s: string) =>
  s.normalize("NFKC").trim().replace(/^@/, "").replace(/\s+/g, " ").toLowerCase();

/**
 * How people show to an agent: by name; by id when they have none, or when
 * another here has the same one.
 */
export function shownPeople(ids: string[], names: Record<string, string>): string[] {
  const named = ids.map((id) => {
    const name = nameOf(id, names);
    return name === "someone" ? id : name;
  });
  return named.map((name, i) =>
    name !== ids[i] && named.filter((n) => plain(n) === plain(name)).length > 1
      ? `${name} (${ids[i]})`
      : name
  );
}

/**
 * The person a message is for, among the chat's (`people`, their ids): by id,
 * by name, or `Name (id)` as they're listed; left out, the only person here.
 */
export async function whom(
  ctx: Context,
  people: string[],
  asked: string,
): Promise<{ id: string; name: string } | { why: string; names: string[] }> {
  const names = people.length ? await namesFor(ctx, people).catch(() => ({})) : {};
  const shown = shownPeople(people, names);
  const at = (i: number) => ({ id: people[i], name: shown[i] });
  if (!asked) {
    return people.length === 1 ? at(0) : { why: "say who it's for (to).", names: shown };
  }
  const want = plain(asked);
  const bare = (id: string) => plain(id).replace(/^person:/, "");
  const byId = people.findIndex((id) => bare(id) === bare(asked));
  if (byId >= 0) return at(byId);
  const byName = people.flatMap((id, i) =>
    plain(shown[i]) === want || plain(nameOf(id, names)) === want ? [i] : []
  );
  if (byName.length === 1) return at(byName[0]);
  if (byName.length > 1) {
    return {
      why: `more than one person here is called "${asked}": say which, as listed.`,
      names: shown,
    };
  }
  return { why: `nobody called "${asked}" here.`, names: shown };
}

/** The `send_message` tool as an agent sees it: whom it can reach and how. */
export function sendTool(
  others: [string, Agent][],
  people: string[],
  /** The app shows threads as channels: a new one is a new channel, made when asked. */
  channels = false,
): LlmTool {
  const agents = others.map(([name, a]) => `- ${name}${a.description ? `: ${a.description}` : ""}`);
  return {
    name: SEND,
    description: [
      "Send a message to another agent or a person. To tell several agents the same thing, " +
      "send one message to all of them (to: a list of their names), not one each: they each " +
      "reply, and it shows once, with everyone it's for.",
      "Every thread stands alone: what's said in one, your answers too, is read and answered " +
      "there, and nothing moves to another by itself.",
      "To an agent here, your turn pauses once this step's tools run, and resumes when every " +
      "message you sent in it has a reply: send several in one step to work in parallel. With " +
      "mode notify, your turn goes on, and each reply comes to you while you work, or starts a " +
      "turn of yours here. To a person here, it's said at once and your turn goes on: for word " +
      "while you work. To ask them something and stop until they answer, set mode await (or " +
      "ask in your answer, which ends your turn).",
      "A reply needs no reply. In a turn that one started, do what it calls for; if it changes " +
      "what you told someone, send them a message; with nothing left to do, end without a word: " +
      "nobody waits, and saying that there's nothing more only sets others going.",
      "in: where it goes. Left out, it's thread: here, for everyone in it. subthread: a thread " +
      "of its own hanging from your message, for work that takes more than a reply. Who you send " +
      "it to works there, seeing this conversation up to your message; it may be you (you take " +
      "it on there, beside this), and anyone here can be asked there. You don't wait for " +
      "it: ask here for what your own answer needs. Say in your message what you need back here " +
      "and who needs it, or that nothing is. For one result that takes several agents, send it " +
      "to yourself and ask them there. new_thread: a separate conversation that starts from your " +
      "message alone." +
      (channels
        ? " Here, conversations are a space's channels, few and long-lived: start a " +
          "new_thread only when someone asks for one."
        : ""),
      "also: true, from a subthread: your message is said there and in the thread it hangs " +
      "from too, to whoever it's to, who reads it there and answers there. It's how what someone " +
      "there needs gets out of a subthread (a result, or a question that stops the work): once, " +
      "whole, not each step. What nobody there needs stays in the subthread.",
      "thread: a conversation that's there already, by its id. A subthread of this " +
      "conversation (its id shows where it hangs: [subthread <id>]; list_conversations lists " +
      "them too), to anyone, yourself too: it's answered there. Another " +
      "conversation (list_conversations lists them), of this space or of another where the " +
      "person you work for can write: who answers there gets it (to, or the chat's own " +
      "agent), it says where it came from, and the answer comes back here. Say everything " +
      "needed: this conversation doesn't go along.",
      "space: to hand work that belongs to another space to who answers there, the id of one " +
      "your context lists: a new chat opens there, which its members see. to is optional, and " +
      "that may be you: you then work there as anyone there would, with that space's memories " +
      "and tools. Either way, say everything needed: this conversation doesn't go along, and " +
      "whoever is there can read it. Don't hand work back where it came from: answer it.",
      ...(agents.length ? ["Agents:", ...agents] : []),
      ...(people.length ? [`People: ${people.join(", ")}`] : []),
    ].join("\n"),
    input: {
      type: "object",
      properties: {
        to: {
          anyOf: [{ type: "string" }, { type: "array", items: { type: "string" } }],
          description: "One agent or person, by name as listed (a person's id works too), or " +
            "several agents, as a list, for one message to all of them (in this space's " +
            "conversations). Left out, the one person in this chat.",
        },
        text: { type: "string" },
        in: {
          type: "string",
          enum: PLACES,
          description: "Where it goes: thread (the default), subthread or new_thread.",
        },
        title: {
          type: "string",
          description:
            "Whenever your message opens a thread (a subthread, a new thread, a chat in " +
            'another space), what it\'s about in a few plain words ("Pricing page copy"): ' +
            "everyone finds it by that.",
        },
        also: {
          type: "boolean",
          description: "From a subthread: say it in the thread it hangs from too, to whoever " +
            "it's to, who answers there.",
        },
        thread: {
          type: "string",
          description: "A conversation that's there already, by its id: a subthread of this " +
            "one, or another.",
        },
        space: { type: "string", description: "Another space's id, to hand work to its agents." },
        mode: {
          type: "string",
          enum: ["await", "notify"],
          description: "For a message said here. await (the default): your turn stops until they " +
            "answer. notify: your turn goes on, and each reply comes to you as you work or in a " +
            "later turn. To a person, notify unless you say await.",
        },
        waitForReply: {
          type: "boolean",
          description: "The older way to say mode: true is await, false is notify.",
        },
      },
      required: ["text"],
    },
  };
}
