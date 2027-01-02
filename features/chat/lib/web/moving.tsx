/**
 * Who'll see a chat moved to another space, said before it moves (kind
 * `chat.moving`, item the chat `{ _id }`, hints `{ to }`: the space), from
 * `thread.moving`: "Everyone in Launch (12 people) will see this whole
 * conversation. It drew on Squad 1 and Finance." Moving into your own
 * Personal space, only you will. What it drew on names the spaces you
 * reach (a Personal one as yours, or as its person's) and counts the rest.
 * The move palette's question shows it as its note. Shown to more people where
 * it is (hints `{ in }`: the list of who'll see it), what's in it already, for
 * the control that changes it to say (details.tsx).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Moving, MovingPlace } from "../../collections/thread.ts";
import { names } from "./who.ts";
import { say } from "./words.ts";
import { nameOf, namesIn, PERSONAL } from "../../../spaces/contract.ts";

/** The spaces a conversation drew on, in words: a Personal one as yours, or its person's; the rest, counted. */
function drawnOn(
  { drew, elsewhere }: Pick<Moving, "drew" | "elsewhere">,
  me: string,
  named: Record<string, string>,
): string[] {
  const called = (place: MovingPlace) =>
    place.kind !== PERSONAL
      ? place.name
      : place.owner && place.owner !== me
      ? say("theirPersonalSpace", { name: nameOf(place.owner, named) })
      : say("yourPersonalSpace");
  return [
    ...drew.map(called),
    ...(elsewhere === 1
      ? [say("anotherSpace")]
      : elsewhere > 1
      ? [say("otherSpaces", { count: elsewhere })]
      : []),
  ];
}

/**
 * What moving there means, as sentences: who'll see it (`me`, the person
 * moving it; `named`, people's names by id, for others' Personal spaces),
 * and what it drew on, when it drew on anything.
 */
export function movingSaid(moving: Moving, me: string, named: Record<string, string>): string {
  const theirs = (place: MovingPlace) => !!place.owner && place.owner !== me;
  const { to, people = 0 } = moving;
  const who = !to
    ? undefined
    : to.kind === PERSONAL
    ? theirs(to) ? say("movingTheirs", { name: nameOf(to.owner!, named) }) : say("movingYours")
    : people > 0
    ? say("movingEveryone", { space: to.name, count: people })
    : say("movingEveryoneThere", { space: to.name });
  const on = drawnOn(moving, me, named);
  return [who, ...(on.length ? [say("movingDrew", { spaces: names(on) })] : [])]
    .filter(Boolean).join(" ");
}

/**
 * What's in it already, for whoever else will see it, in the middle of a sentence: "340 messages
 * and 5 files, some drawn from Squad 1 and Finance".
 */
export function showingSaid(moving: Moving, me: string, named: Record<string, string>): string {
  const messages = say("messageCount", { count: moving.messages });
  const all = moving.files
    ? names([messages, say("fileCount", { count: moving.files })])
    : messages;
  const on = drawnOn(moving, me, named);
  return on.length ? say("showingDrew", { what: all, spaces: names(on) }) : all;
}

export const movingView = (t: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const to = typeof ctx.hints.to === "string" ? ctx.hints.to : undefined;
  const list = to ? [to] : Array.isArray(ctx.hints.in) ? ctx.hints.in as string[] : undefined;
  if (!t._id || !list) return null;
  // Null when the person doesn't reach that space: nothing to say.
  const moving = ctx.db.collection("thread").query<Moving | null>("moving", {
    thread: t._id,
    in: list,
  }).value;
  if (!moving) return null;
  const me = ctx.viewer?.name ?? "";
  const owners = [...(moving.to ? [moving.to] : []), ...moving.drew]
    .flatMap((p) => p.kind === PERSONAL && p.owner && p.owner !== me ? [p.owner] : []);
  return (
    <span className="chat-moving">
      {(to ? movingSaid : showingSaid)(moving, me, owners.length ? namesIn(ctx, owners) : {})}
    </span>
  );
};
