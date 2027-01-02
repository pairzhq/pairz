/**
 * Where you are, for agents (the chat feature's `where` context): the space a
 * conversation is in, who its members are, which agents work there, what it draws on, and who it's
 * shared with on its own (a contact: someone outside the org, who sees only
 * it), or, seen by several spaces or all of them, which; so an agent knows
 * who will see what it writes there, and what it can read.
 */
import type { ViewContext } from "../../../../runtime/mod.ts";
import { seenOf, spaceIn, type Team, type Thread } from "../../../chat/contract.ts";
import type { Member } from "../../collections/member.ts";
import { nameOf, namesIn } from "../../lib/names.ts";
import { docKey } from "../../lib/reach.ts";
import { ALL, GUESTS, OUT } from "../../lib/seen.ts";

type Space = { _id: string; name: string; kind: string; owner?: string };

const who = (key: string) => {
  const [kind, ...rest] = key.split(":");
  return { kind, id: rest.join(":") };
};

/** `a shared space`, `an org space`. */
const kindOf = (kind: string) => `${/^[aeiou]/i.test(kind) ? "an" : "a"} ${kind} space`;

/**
 * Where more than one space sees it: which, said plainly, since what's written there is read by
 * everyone in any of them, and what can be read there, only what they all see.
 */
function seenByMore(thread: Thread, ctx: ViewContext<string>): string | undefined {
  const list = seenOf(ctx, thread);
  if (!list) return undefined;
  const channel = thread.fork && thread.parent
    ? ctx.db.collection<Thread>("thread").findOne({ _id: thread.parent.thread }).value
    : thread;
  const named = channel?.channel && channel.title ? `#${channel.title}` : "a conversation";
  const all = list.includes(ALL);
  const ids = all ? list.filter((one) => one.startsWith(OUT)).map((one) => one.slice(1)) : list;
  const spaces = ctx.db.collection<Space>("space").find({ _id: { $in: ids } }).value ?? [];
  // A space its person isn't in goes unnamed.
  const known = ids.flatMap((id) => spaces.find((s) => s._id === id)?.name ?? []);
  const names = [
    ...known,
    ...(known.length < ids.length ? [known.length ? "others" : "spaces you can't name"] : []),
  ];
  const which = names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : names[0];
  const guests = list.includes(GUESTS);
  return [
    all
      ? `This conversation is in ${named}, which all the org's spaces see${
        ids.length ? ` but ${which}` : ""
      }: everyone in the org reads what you write here${
        guests ? ", guests from outside it too" : ids.length ? "" : ", but its guests"
      }.`
      : `This conversation is in ${named}, which ${which} see together: everyone in any of them reads what ` +
        "you write here.",
    "You read here only what all of them see, and what's in the Personal space of the person you " +
    "work for. What's kept in one space stays there: say so, and that they can ask in that space.",
  ].join("\n");
}

export default (thread: Thread, ctx: ViewContext<string>) => {
  const at = spaceIn(thread);
  if (!at) return thread.in ? seenByMore(thread, ctx) : undefined;
  const space = ctx.db.collection<Space>("space").findOne({ _id: at }).value;
  const members = ctx.db.collection<Member>("member").find({ space: at }).value ?? [];
  const team = ctx.db.collection("thread").query<Team>("agents", { in: at }).value;
  const sources = ctx.db.collection<Member>("member").find({ member: `space:${at}` }).value ??
    [];
  const outside = thread._id
    ? ctx.db.collection<Member>("member").find({ space: docKey("thread", thread._id) }).value ?? []
    : [];
  if (!space) return undefined;
  // People by name.
  const names = namesIn(ctx, [
    ...(space.owner ? [space.owner] : []),
    ...members.filter((m) => m.member.startsWith("person:")).map((m) => m.member),
    ...outside.map((m) => m.member),
  ]);
  const shared = outside.length
    ? `Also in it, from outside the org: ${
      outside.map((m) => nameOf(m.member, names)).join(", ")
    }. They see only this conversation: whatever you write here, they read too.`
    : "";
  if (space.kind === "personal") {
    const owner = nameOf(space.owner ?? "", names);
    return `This conversation is in ${owner}'s Personal space: only ${owner} sees what's here.`;
  }
  const people = members.map((m) => ({ ...who(m.member), role: m.role }))
    .filter((m) => m.kind !== "space")
    .map((m) =>
      `${m.kind === "person" ? nameOf(m.id, names) : m.id} (${
        m.kind === "person" ? "" : `${m.kind}, `
      }${m.role})`
    );
  const agents = team?.here ?? [];
  return [
    `This conversation is in ${space.name} (${kindOf(space.kind)}). What you write here, its ` +
    `members see.`,
    people.length ? `Its members: ${people.join(", ")}.` : "",
    agents.length ? `Agents that work here: ${agents.join(", ")}.` : "",
    sources.length
      ? `It draws on: ${sources.map((s) => `${s.space} (${s.role})`).join(", ")}.`
      : "",
    shared,
  ].filter(Boolean).join("\n");
};
