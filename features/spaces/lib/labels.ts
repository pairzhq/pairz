/**
 * Where an agent's work may go, and what it drew on, on the record.
 *
 * - **The bound.** Work done for someone reads only what both its destination and its asker reach
 *   (reach.ts). Its answer there needs nothing more: everyone it's shown to could see what it
 *   read, but for what's its person's own, theirs to have said where they asked.
 * - **Going wider is a share.** What it writes where not all readers reach its bound (a Personal
 *   space's agent posting in Launch, a team's answering a contact) is refused (`needs_approval`)
 *   until its person says yes to that place (`approved` on the actor: the turn sets it from their
 *   answer). Nothing is ever hidden once written.
 * - **Elevating, in front of a contact.** For an agent answering in a conversation shared with a
 *   contact, an Action's job goes beyond its caller (`ctx.as()`) only if that Action lets a
 *   contact call it (its `allow`): the tools an app offers there are its own choice. What the
 *   app's own rules do by themselves (moving a contact's chat to people) is a Processor that
 *   declares a grant (`as`), for nobody, so it's asked nothing here. The agent asked about is the
 *   nearest one at work (`behalfOf`), however far its code went on. Limit: one agent made from
 *   another without a conversation (`thread: undefined`) hides the earlier.
 * - **On the record.** A document an agent writes in a collection that keeps it (`drew: true` in
 *   `shared`) says which other spaces its job read, for whoever moves its conversation
 *   (chat.move): never a gate, and only spaces its own readers reach.
 */
import type { Actor, Labels, ReadContext } from "../../../runtime/mod.ts";
import { behalfOf, whereOf } from "../../../runtime/mod.ts";
import { beyond } from "./audience.ts";
import { approved, CHAT, coverOf, narrows, sharedWith } from "./reach.ts";
import type { Shared } from "./rules.ts";
import { isAll, placeKey, type Seen, spacesOn } from "./seen.ts";

/** The `shared` resource; an entry is a collection's own key, never what objects inherit. */
const sharedOf = (ctx: ReadContext) => (ctx.resources.shared ?? {}) as Shared;
const entryOf = (shared: Shared, collection: string) =>
  Object.hasOwn(shared, collection) ? shared[collection] : undefined;

/**
 * Where a document that says `says` is shown: the conversation it's part of (a message's chat) or
 * is, when that's shared on its own with someone outside its space; else where it says.
 */
async function showsAt(
  collection: string,
  doc: Record<string, unknown>,
  says: string | Seen,
  part: string | undefined,
  ctx: ReadContext,
): Promise<string | Seen> {
  const of = part ?? (collection === CHAT ? CHAT : undefined);
  const id = part ? doc[part] : doc._id;
  if (!of || typeof id !== "string") return says;
  const whole = placeKey(of, id);
  return (await sharedWith(whole, ctx)).length ? whole : says;
}

/** The most of a document a share's ask shows of it. */
const PREVIEW = 280;

/** What a document says, shortly, for whoever is asked to share it: its text, else its title or name. */
function previewOf(doc: Record<string, unknown>): string | undefined {
  const said = [doc.text, doc.title, doc.name].find((v) => typeof v === "string" && v.trim());
  if (typeof said !== "string") return undefined;
  const text = said.trim();
  return text.length > PREVIEW ? `${text.slice(0, PREVIEW - 1).trimEnd()}…` : text;
}

/**
 * The refusal of a share, saying what its person is asked about: where it
 * would show (`to`), as people say it (`named`), and what it would say
 * (`preview`); its `detail`, so that reaches the turn that asks them.
 */
export const needsApproval = (to: string, named: string, preview?: string) => {
  const detail = { to, named, ...(preview ? { preview } : {}) };
  return Object.assign(
    new Error(
      `That would show ${named} what this conversation may draw on, and not everyone there can ` +
        "see it: the person this is done for has to say yes first.",
    ),
    { code: "needs_approval", ...detail, detail },
  );
};

/** An agent answering in a conversation (`thread`), if that's who `actor` is. */
const atWork = (actor: Actor | undefined) =>
  actor?.kind === "agent" && typeof actor.thread === "string" ? actor : undefined;

export const labels: Labels = {
  read(collection, docs, ctx) {
    const shared = entryOf(sharedOf(ctx), collection);
    // An agent is meant for everywhere it works: it says nothing.
    if (!shared || shared.works) return [];
    const field = shared.field ?? "in";
    return docs.flatMap((doc) => [
      // Nor what all spaces see: it's in each of them.
      ...(Array.isArray(doc[field]) ? spacesOn(doc[field] as Seen) : [doc[field]]).filter((
        one,
      ): one is string => typeof one === "string" && !isAll(one)),
      ...(Array.isArray(doc.drew) ? doc.drew as string[] : []),
    ]);
  },
  async write(actor, collection, doc, read, ctx) {
    const all = sharedOf(ctx);
    const shared = entryOf(all, collection);
    if (!shared || shared.works) return doc;
    // Who only watches it (`own`) was let to by people already: it's shown to those whose it is.
    const says = doc[shared.own ?? shared.field ?? "in"] as string | Seen | undefined;
    if (!says) return doc;
    const narrow = narrows(actor) && whereOf(actor) !== undefined;
    const to = narrow ? await showsAt(collection, doc, says, shared.part, ctx) : says;
    const wider = narrow ? await beyond(actor, to, ctx) : undefined;
    if (wider && !approved(actor, wider.to, says)) {
      throw needsApproval(wider.to, wider.named, previewOf(doc));
    }
    if (!shared.drew || actor.kind !== "agent" || typeof says !== "string") return doc;
    // All its record may say: what everyone it's shown to reaches.
    const cover = narrow ? await coverOf(to as string, ctx) : undefined;
    const drew = [
      ...new Set([...(Array.isArray(doc.drew) ? doc.drew as string[] : []), ...read]),
    ].filter((one) => one !== says && (!cover || cover.has(one))).sort();
    return drew.length ? { ...doc, drew } : doc;
  },
  async elevate(actor, allow, ctx) {
    // The agent at work, however its code went on (as its person, as the system): itself, or
    // the nearest who works on its principal's behalf, which every actor made since keeps
    // (`behalf`): an agent working for someone or for nobody.
    const agent = atWork(actor) ?? atWork(behalfOf(actor));
    if (!agent) return true;
    const outside = await sharedWith(placeKey(CHAT, agent.thread as string), ctx);
    if (!outside.some((member) => member.startsWith("contact:"))) return true;
    // An Action of the app's own (no `allow`) is what its tool chose to do; one people call is
    // let in only if a contact could call it themselves.
    if (!allow || await allow({ kind: "contact", id: "" }, undefined)) return true;
    return "what everyone in this conversation may see";
  },
};
