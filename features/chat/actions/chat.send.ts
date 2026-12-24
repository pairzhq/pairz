/**
 * A person's message, or a contact's (someone outside the org, in a chat
 * shared with them: the rules keep them to it). It goes to `to` when given,
 * else to the agents `@mentioned` in it, else to the sender of the message
 * it replies to, else to the thread's agents (a new thread's: those it
 * names, or who answers new chats in its space); `to: []`, to nobody: it's
 * said, agents read it later, and none answers it (what someone did on a
 * page beside the chat). A contact's goes to the sender of what it replies
 * to, else the thread's agents: never whom it names, though it too may say
 * something to nobody (`to: []`). With `agents: false` ("No agent"), or in
 * a thread where people talk (`peopleOnly`) when it names no agent, it goes
 * to the people it names, else nobody: no agent answers it (in a
 * `peopleOnly` thread, a reply to an agent's question still goes to it). It replies to the message it names (`replyTo`), one of the
 * same conversation that its sender reads; naming none, to the question an agent still waits
 * on its sender for (`awaited`: asked here, else asked elsewhere by an agent whose turn waits
 * here), so a page need not say what its next message answers; never when sent for the person
 * (`via`), nor to an agent it doesn't go to. Only agents answering in
 * its space answer there: naming one that doesn't fails (`not_here`). Its
 * files are the sender's own uploads (`chat.attach`), named by id: a call
 * carries no file's content, so a message of ten large ones goes as quickly
 * as one of words. They join its conversation in its own commit. Audio
 * sent with it is transcribed first (what agents read): if that fails,
 * nothing is sent and the call fails with `transcription_failed`; while the
 * org can't spend, it goes without its text and says why (`untranscribed`);
 * `transcribe: false` sends it as it is. `via` says what sent it for the
 * person (a routine); a new thread takes `title` and `renamable` in the same
 * commit, so its first turn already has them. `tap` says it was a choice
 * tapped (a button), not typed. With `quiet`, agents answer once the sender
 * has been quiet that long (a burst of short messages, answered together).
 *
 * A contact's message says at most `CONTACT_TEXT` characters, says nothing
 * of what sent it (`via`: never "a routine"), never titles its chat nor
 * lets an agent rename it (`title`, `renamable`: what its people see), and
 * is let in by the app's `contactSend` hooks first (the web lines': a
 * web line's limits, the files it takes, its visitor's own chat, made with
 * its first message, where it goes when it names none). A hook refuses it,
 * or says where it goes and that its audio goes untranscribed (`transcribe:
 * false`).
 * People's messages go as ever.
 *
 * `under` (a message's id) writes in the thread hanging from that message
 * (its subthread, `<message>:sub`, as an agent's `send_message` opens one),
 * made by the first reply: a fork of the message's thread at it, in its
 * space, with the agent who wrote it (else that thread's agents). The
 * message then says it has one (`subthread`). With `also`, the reply is said
 * in that thread too, to nobody (`to: []`, `also`: the subthread it came
 * from), so everyone there reads it and no agent answers it there. A contact
 * replies under nothing.
 */
import { type Actor, type Context, defineAction, failure } from "../../../runtime/mod.ts";
import { type Transcript, unfunded } from "../../models/contract.ts";
import type { File } from "../collections/file.ts";
import { drafter, themselves } from "../lib/file.ts";
import type { Message } from "../collections/message.ts";
import type { Thread } from "../collections/thread.ts";
import {
  agentsNamed,
  handles,
  mentions,
  NO_ANSWER,
  now,
  type Roster,
  rosterOf,
} from "../lib/agents.ts";
import { CONTACT_TEXT, letIn } from "../lib/contact-send.ts";
import { chatOf, subthreadOf } from "../lib/chat-of.ts";
import { awaitedOf } from "../lib/awaits.ts";
import { deliver } from "../lib/delivery.ts";
import { movedBy, revived, startedWith } from "../lib/summary.ts";
import { type Integer, settingsOf } from "../lib/types.ts";

// What a message is sent with. Its comments are `//`: a doc comment would be a description its
// schema never had.
type Sent = {
  thread?: string;
  // What it says; a message with files may say nothing (a voice message).
  text?: string;
  /** @minLength 1 */
  from?: string;
  to?: string[];
  replyTo?: string;
  // Where a new thread goes (a space); an existing one stays where it is.
  in?: string;
  // Files it sends: the sender's own uploads (`chat.attach`), by id, in the order shown
  // (`MOST_FILES` at most).
  /** @maxItems 10 */
  files?: {
    /** @minLength 1 */
    id: string;
  }[];
  // False: audio goes without a transcript (as when transcribing it failed).
  transcribe?: boolean;
  // What sent it for the person: a routine. Their own message still, under their name.
  via?: {
    /**
     * @minLength 1
     * @maxLength 40
     */
    kind: string;
    /**
     * @minLength 1
     * @maxLength 120
     */
    name: string;
    // A path on this app, never another site.
    /**
     * @pattern ^/[^/\\]
     * @maxLength 300
     */
    path?: string;
  };
  // What a new thread is called (an existing one keeps its name).
  /**
   * @minLength 1
   * @maxLength 120
   */
  title?: string;
  // A choice tapped, not typed (a button's): what it means (`id`), what it said (`title`, the
  // message's text when it says none) and the addition it was in (`key`).
  tap?: {
    /**
     * @minLength 1
     * @maxLength 256
     */
    id: string;
    /** @maxLength 256 */
    title?: string;
    /** @maxLength 120 */
    key?: string;
  };
  // A new thread an agent may name, as what it found.
  renamable?: boolean;
  // Ms the sender may write on before agents answer (a customer writing in bursts): they answer
  // once it's been quiet that long, everything at once.
  /**
   * @minimum 0
   * @maximum 30000
   */
  quiet?: Integer;
  // The message it replies under: it goes to the thread hanging from it, made if need be.
  /** @minLength 1 */
  under?: string;
  // With `under`: said in that message's thread too, to nobody there.
  also?: boolean;
  // False: no agent answers it ("No agent"): it goes to the people it names, else nobody.
  agents?: false;
};

/**
 * The `@word`s in `text` that name someone who can be addressed: an agent
 * (the app's, a source's, or one answering here), one of the thread's agents,
 * or a person who has spoken in or been written to in the thread. Any other
 * `@word` (a social handle, say) is plain text.
 */
async function mentionsIn(
  ctx: Pick<Context, "resources" | "call" | "db">,
  text: string,
  thread: string,
  roster: Roster,
  members: string[],
): Promise<string[]> {
  const candidates = handles(text);
  if (!candidates.length) return [];
  const agents = await agentsNamed(ctx, candidates);
  const known = new Set([...roster.here, ...members, ...Object.keys(agents)]);
  const messages = ctx.db.collection<Message>("message");
  const named: string[] = [];
  for (const name of candidates) {
    if (
      known.has(name) || await messages.findOne({ thread, $or: [{ from: name }, { to: name }] })
    ) {
      named.push(name);
    }
  }
  return mentions(text, named);
}

/**
 * The question a message naming none answers: the newest one an agent still
 * waits on its sender for, asked in this conversation; else asked of them
 * elsewhere by an agent whose turn waits here (what they tell it here is their
 * answer, and resumes that turn, not a second one). Only an agent the message
 * goes to, when it names any (`to`, `@mentions`). Questions here are read as
 * the sender, as they read them; what runs here asked elsewhere (only its id
 * is used), and whether a run still waits, as the system: they're the agents'
 * own.
 */
async function awaited(
  ctx: Context,
  thread: string,
  sender: string,
  named?: string[],
): Promise<Message | null> {
  const system = ctx.as();
  const ours = (m: Message) => !named || named.includes(m.from);
  const asked = (await ctx.db.collection<Message>("message").find(
    { thread, to: sender, replyTo: { $exists: false }, expectReply: { $ne: false } },
    { sort: { at: -1 }, limit: 5 },
  )).filter(ours);
  const [here] = await awaitedOf(system.db, asked, sender);
  if (here) return here;
  const elsewhere = (await system.db.collection<Message>("message").find(
    { "home.thread": thread, to: sender, mode: "await" },
    { sort: { at: -1 }, limit: 5 },
  )).filter(ours);
  const [open] = await awaitedOf(system.db, elsewhere, sender);
  return open ?? null;
}

/**
 * The message a reply goes under (`under`): one its sender reads, said where
 * people read it (no agent's private step, no reply held apart), and not a
 * contact's to make. `thread`, if given too, is the one hanging from it.
 */
async function underOf(
  ctx: Context,
  input: { under?: string; thread?: string },
  contact: boolean,
): Promise<Message> {
  if (contact) throw failure("invalid", "A contact replies in their chat.", { public: true });
  const root = await ctx.db.collection<Message>("message").findOne({ _id: input.under! });
  if (!root || root.private) {
    throw failure("not_found", `No message "${input.under}" to reply under.`, { public: true });
  }
  if (input.thread && input.thread !== subthreadOf(root._id)) {
    throw failure("invalid", `Replies under "${root._id}" go in "${subthreadOf(root._id)}".`, {
      public: true,
    });
  }
  return root;
}

/** Those of `names` who are people, not agents. */
async function peopleIn(ctx: Context, names: string[]): Promise<string[]> {
  if (!names.length) return names;
  const agents = await agentsNamed(ctx, names);
  return names.filter((name) => !agents[name]);
}

/** Who answers in a thread hanging from `root`, made now: the agent who wrote it, else its thread's. */
async function underWith(ctx: Context, root: Message): Promise<string[]> {
  if (Object.keys(await agentsNamed(ctx, [root.from])).length) return [root.from];
  const parent = await ctx.db.collection<Thread>("thread").findOne({ _id: root.thread });
  return parent?.agents ?? [];
}

/** Who a message is from, pinned to whoever sends it: a person by id, a contact as `contact:<id>`. */
const fromOf = (actor?: Actor) =>
  actor?.kind === "person"
    ? actor.id
    : actor?.kind === "contact"
    ? `contact:${actor.id}`
    : undefined;

export default defineAction({
  description:
    "Sends a message in a chat, as a person or a contact: to `to`, else the agents it @mentions, else the chat's agents",
  // People and contacts write as themselves: their own messages, never an agent its person's.
  allow: themselves,
  run: async (ctx, input: Sent) => {
    const said = input.text ?? input.tap?.title ?? "";
    if (!said.trim() && !input.files?.length) {
      throw Object.assign(new Error("A message says something, or sends a file"), {
        code: "invalid",
      });
    }
    // Its files: the sender's drafts, which only the system reads before they're sent.
    const by = drafter(ctx.actor)!;
    const drafts = ctx.as().db.collection<File>("file");
    const ids = (input.files ?? []).map((f) => f.id);
    if (new Set(ids).size < ids.length) {
      throw failure("invalid", "A message sends each file once.", { public: true });
    }
    const mine = ids.length
      ? await drafts.find({ _id: { $in: ids }, draft: by }, { projection: { data: 0 } })
      : [];
    const unsent = ids.find((id) => !mine.some((f) => f._id === id));
    if (unsent) {
      throw failure(
        "not_found",
        `No file "${unsent}" of yours to send: upload it first (chat.attach).`,
        { public: true },
      );
    }
    const attached = ids.map((id) => mine.find((f) => f._id === id)!);
    // A contact talks with whom its chat is with: what it says names nobody else, and the app
    // lets it in first (its line's limits, the files it takes, its own chat).
    const contact = ctx.actor?.kind === "contact";
    // A contact names no agent, but may say something to nobody: no agent answers it.
    const nobody = input.to?.length === 0;
    if (contact && said.length > CONTACT_TEXT) {
      throw failure("invalid", `A message says ${CONTACT_TEXT} characters at most.`, {
        public: true,
      });
    }
    const allowed = contact
      ? await letIn(ctx, {
        ...(input.thread ? { thread: input.thread } : {}),
        files: attached.map((f) => ({ name: f.name, type: f.type, size: f.size })),
        ...(nobody ? { to: [] as [] } : {}),
      })
      : {};
    const threads = ctx.db.collection<Thread>("thread");
    // Under a message: the thread hanging from it, which the first reply makes.
    const root = input.under ? await underOf(ctx, input, contact) : null;
    const named = root ? subthreadOf(root._id) : input.thread ?? allowed.thread;
    const threadId = named ?? crypto.randomUUID();
    const existing = named ? await threads.findOne({ _id: threadId }) : null;
    const from = fromOf(ctx.actor) ?? input.from ?? "user";
    const where = existing ? existing.in : root ? root.in : input.in;
    const roster = await rosterOf(ctx, where);
    // A thread hanging from a message that has no agent of its own (one an agent opened with a
    // person) has who wrote that message, as a reply under it would: so a reply there is answered.
    const hung = existing && !existing.agents?.length && existing.fork && existing.parent?.message
      ? await ctx.db.collection<Message>("message").findOne({ _id: existing.parent.message })
      : null;
    // A channel opened while nobody worked in its space (its starter, before its first agents
    // came) has whoever answers new chats there now, as its page shows.
    const members = existing
      ? existing.agents?.length
        ? existing.agents
        : hung
        ? await underWith(ctx, hung)
        : existing.channel
        ? roster.default
        : []
      : root
      ? await underWith(ctx, root)
      : roster.default;
    const mentioned = contact ? [] : await mentionsIn(ctx, said, threadId, roster, members);
    // What it answers: the message it names, one the sender reads in this conversation; naming
    // none, the question an agent waits on its sender for (not when sent for them: a routine's).
    const found = input.replyTo
      ? await ctx.db.collection<Message>("message").findOne({ _id: input.replyTo })
      : null;
    const replied = input.replyTo
      ? found?.thread === threadId || found?.subthread === threadId ? found : null
      : existing && !input.via && !nobody && input.agents !== false
      ? await awaited(
        ctx,
        threadId,
        from,
        contact ? undefined : input.to ?? (mentioned.length ? mentioned : undefined),
      )
      : null;
    // "No agent", or a thread where people talk and nothing names an agent: the people it names.
    const people = !contact && !input.to && (input.agents === false || existing?.peopleOnly)
      ? await peopleIn(ctx, mentioned)
      : undefined;
    // A contact's message goes where a contact's goes (above): "No agent" isn't theirs to choose.
    const noAgent = !!people &&
      (input.agents === false || (people.length === mentioned.length && !replied));
    const asked = (contact ? (nobody ? [] : undefined) : input.to) ??
      (noAgent ? people! : mentioned.length ? mentioned : replied ? [replied.from] : members);
    // Agents answer only where they work: one named that doesn't is refused; one gone, left out.
    const agents = await agentsNamed(ctx, asked);
    const away = roster.open
      ? []
      : asked.filter((name) => agents[name] && !roster.here.includes(name));
    if (away.length && (input.to || mentioned.length)) {
      throw Object.assign(
        new Error(
          `${away.join(", ")} ${away.length === 1 ? "doesn't" : "don't"} answer here: add ${
            away.length === 1 ? "it" : "them"
          } to this space (as an editor) first.`,
        ),
        { code: "not_here", agents: away },
      );
    }
    const to = asked.filter((name) => !away.includes(name));
    // A new thread is with whom it was started with: the agents named, or the space's.
    const chosen = to.filter((name) => agents[name]);
    const joined = existing ? members : chosen.length ? chosen : members;
    const id = crypto.randomUUID();
    // What audio says, before anything is sent: agents read it. Each recording read on its own.
    // Or why it isn't transcribed, when that's that the org can't spend: it's sent all the same.
    const heard = await Promise.all(attached.map(
      async (f): Promise<{ transcript?: string; untranscribed?: string }> => {
        if (input.transcribe === false || allowed.transcribe === false) return {};
        if (!f.type.startsWith("audio/")) return {};
        const audio = (await drafts.findOne({ _id: f._id, draft: by }))?.data ?? "";
        try {
          const { text } = await ctx.call<Transcript>("transcription.transcribe", {
            model: settingsOf(ctx).transcriber ?? "transcribe",
            audio,
            type: f.type,
            filename: f.name,
            tags: {
              thread: threadId,
              purpose: "transcription",
              ...(where ? { space: where } : {}),
            },
          });
          return { transcript: text.trim() };
        } catch (error) {
          const why = unfunded(error);
          // What an org has left is its people's to know, not a contact's.
          if (why) return { untranscribed: contact ? "spending" : why };
          throw Object.assign(
            new Error(`Couldn't transcribe ${f.name}: ${(error as Error).message}`),
            { code: "transcription_failed" },
          );
        }
      },
    ));
    // The drafts go where the message goes, with what their audio says, drafts still: nobody
    // else reads them yet. Only the system reaches a draft in no conversation; once there, its
    // sender's commit below sends it, under the rules as the message is.
    // One an earlier send placed and didn't send loses what that send gave it.
    for (const [i, f] of attached.entries()) {
      const { transcript } = heard[i];
      const unset = {
        ...(where ? {} : { in: "" }),
        ...(transcript === undefined ? { transcript: "" } : {}),
      };
      await drafts.updateOne({ _id: f._id, draft: by }, {
        $set: {
          thread: threadId,
          ...(where ? { in: where } : {}),
          ...(transcript !== undefined ? { transcript } : {}),
        },
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      });
    }
    const sent = {
      _id: id,
      ...(attached.length
        ? {
          files: attached.map((f, i) => ({
            id: f._id,
            name: f.name,
            type: f.type,
            size: f.size,
            ...(f.voice ? { voice: f.voice } : {}),
            ...heard[i],
          })),
        }
        : {}),
      thread: threadId,
      from,
      ...(where ? { in: where } : {}),
      to: [...to],
      text: said,
      hops: 0,
      ...(replied ? { replyTo: replied._id } : {}),
      ...(input.via && !contact ? { via: input.via } : {}),
      ...(input.tap ? { tap: input.tap } : {}),
      // Agents answer once its sender has been quiet that long (lib/delivery.ts).
      ...(input.quiet ? { quiet: input.quiet } : {}),
      at: now(),
    };
    // The chat it belongs to, when it's notes or a subthread: archived, it comes back with this.
    const chat = existing ? await chatOf(ctx.as().db, existing) : threadId;
    // The turns it starts, or the run it goes back to, commit with it (lib/delivery.ts).
    await deliver(ctx, sent, async (tx) => {
      // The chat's summary moves with the write that touches it anyway (and an archived one is back).
      if (existing) {
        await tx.db.collection("thread").updateOne({ _id: threadId }, movedBy(sent), NO_ANSWER);
        if (chat !== threadId) await revived(tx, chat);
      } else {
        await tx.db.collection("thread").insertOne({
          _id: threadId,
          agents: root ? members : joined,
          ...(root ? { parent: { thread: root.thread, message: root._id }, fork: true } : {}),
          ...(where ? { in: where } : {}),
          ...(input.title && !contact ? { title: input.title } : {}),
          ...(input.renamable && !contact ? { renamable: true } : {}),
          ...startedWith(sent),
          at: sent.at,
        });
      }
      if (ids.length) {
        const { matchedCount } = await tx.db.collection("file").updateMany(
          { _id: { $in: ids }, draft: by },
          { $unset: { draft: "" } },
        );
        if (matchedCount < ids.length) {
          throw failure("not_found", "A file of this message is gone: upload it again.", {
            public: true,
          });
        }
      }
      await tx.db.collection("message").insertOne(sent);
      // The message it hangs from says it has a thread now, and the reply that opened it, with it.
      if (root && !root.subthread) {
        await tx.call("chat.hung", { message: root._id, subthread: threadId, reply: sent._id });
      }
      // Said where it hangs from too, to nobody there: everyone reads it, no agent answers it.
      if (root && input.also && said.trim()) {
        const copy = {
          _id: crypto.randomUUID(),
          thread: root.thread,
          from,
          ...(where ? { in: where } : {}),
          to: [],
          text: said,
          hops: 0,
          also: threadId,
          at: sent.at,
        };
        await tx.db.collection("thread").updateOne({ _id: root.thread }, movedBy(copy), NO_ANSWER);
        await tx.db.collection("message").insertOne(copy);
      }
    });
    return { thread: threadId, message: sent._id };
  },
});
