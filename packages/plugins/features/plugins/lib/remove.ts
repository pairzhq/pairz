/**
 * Taking a plugin away: what it added goes, last made first, so its prices
 * go before anything else and nothing is charged meanwhile. What people did
 * with it stays (its workflows and their cards, documents, chats), and so does
 * an agent or a skill someone changed, unless they say otherwise. It needs
 * only the record, so a plugin the app doesn't offer any more goes too. The
 * record stays, saying which workflows it left, for the next install to find.
 */
import { type Context, failure } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Install, Named } from "../contract.ts";
import type { PartKind } from "./kinds/kind.ts";
import { putAway, spacesOf } from "./org.ts";
import { forget, installId, installsOf, save } from "./record.ts";
import { changedSince, nameOf, recorded, takeAway } from "./settle.ts";

/** What someone wrote in what the plugin added: theirs to keep when it goes. */
export async function editedOf(ctx: Context, record: Install): Promise<Named[]> {
  const edited: Named[] = [];
  for (const [kind, key] of recorded(record)) {
    if (!await keeps(ctx, kind, key, record)) continue;
    const now = await kind.read(ctx, record.parts[kind.kind]![key], record.space);
    const name = typeof now?.name === "string" ? now.name : key;
    edited.push({ part: nameOf(kind.kind, key), kind: kind.kind, name });
  }
  return edited;
}

/** Whether a part is one its people wrote in: changed, and still there. */
const keeps = async (ctx: Context, kind: PartKind, key: string, record: Install) =>
  !!kind.authored && await changedSince(ctx, kind, key, record) &&
  await kind.read(ctx, record.parts[kind.kind]![key], record.space) !== undefined;

/** Takes a record's parts away, last made first, and says which people keep. */
async function clear(ctx: Context, record: Install, discard: string[] = []): Promise<Named[]> {
  const kept: Named[] = [];
  for (const [kind, key] of recorded(record)) {
    if (kind.lasting) continue;
    const part = nameOf(kind.kind, key);
    if (!discard.includes(part) && await keeps(ctx, kind, key, record)) {
      kept.push({ part, kind: kind.kind, name: key });
    } else await takeAway(ctx, kind, key, record);
    forget(record, kind.kind, key);
  }
  // Nothing of it is left but its workflows.
  delete record.team;
  await save(ctx, { ...record, state: "removed" });
  return kept;
}

type Removed = { record: Install; kept: Named[] };

/**
 * Takes the plugin out of `space`, as the caller; the whole org's, in `*`,
 * out of each space that uses it first, each in a transaction of its own:
 * chats go on meanwhile, and one that's cut short goes on when it's asked
 * again.
 */
export async function remove(
  ctx: Context,
  input: { plugin: string; space: string; discard?: string[] },
): Promise<Removed> {
  const change = (how: typeof input) =>
    ctx.call<Removed>("plugin.change", { work: "remove", ...how });
  if (input.space === ORG) {
    const spaces = (await spacesOf(ctx, installId(input.plugin, ORG)))
      .filter((one) => one.state === "installed").map((one) => one.space);
    const away = await putAway(ctx, spaces);
    for (const space of spaces) {
      if (!away.has(space)) await change({ plugin: input.plugin, space });
    }
  }
  return await change(input);
}

/**
 * Taking it out, in `plugin.change`'s
 * transaction; `discard`: what they changed and don't keep. The whole org's,
 * in `*`, goes from every space that uses it first. Nothing but prices is
 * taken from a space that was put away: those who manage it finish once
 * it's back.
 */
export async function removing(
  ctx: Context,
  name: string,
  space: string,
  { discard }: { discard?: string[] },
): Promise<Removed> {
  const record = await installsOf(ctx).findOne({ _id: installId(name, space) }) as Install | null;
  if (!record || record.state === "removed") {
    throw failure("not_found", `No plugin called "${name}" is installed here.`, { public: true });
  }
  const spaces = record.scope === "org" ? await spacesOf(ctx, record._id) : [];
  const away = await putAway(ctx, spaces.map((one) => one.space));
  for (const one of spaces) {
    if (!away.has(one.space)) {
      await clear(ctx, one);
      continue;
    }
    for (const [kind, key] of recorded(one).filter(([{ kind }]) => kind === "prices")) {
      await takeAway(ctx, kind, key, one);
      forget(one, kind.kind, key);
    }
    await save(ctx, one);
  }
  const kept = await clear(ctx, record, discard);
  return { record: { ...record, state: "removed" }, kept };
}
