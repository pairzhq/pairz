/**
 * Taking a plugin away: what it added goes, last made first, so its prices
 * go before anything else and nothing is charged meanwhile. What people did
 * with it stays (its boards and their cards, documents, chats), and so does
 * an agent or a skill someone changed, unless they say otherwise. It needs
 * only the record, so a plugin the app doesn't offer any more goes too. The
 * record stays, saying which boards it left, for the next install to find.
 */
import { type Context, failure } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Install, Named } from "../contract.ts";
import { KINDS } from "./kinds.ts";
import type { PartKind } from "./kinds/kind.ts";
import { putAway, spacesOf } from "./org.ts";
import { forgotten, installId, installsOf, save, withPart } from "./record.ts";
import { changedSince, nameOf, recorded, takeAway, working } from "./settle.ts";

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

/** Takes a record's parts away, those of the kinds asked for, and says which people keep. */
async function clear(
  ctx: Context,
  from: Install,
  { discard = [], only = () => true }: {
    discard?: string[];
    only?(kind: PartKind): boolean;
  } = {},
): Promise<{ record: Install; kept: Named[] }> {
  const { _id, space } = from;
  const kept: Named[] = [];
  let record = await save(ctx, _id, () => ({ state: "removing", problem: "" }));
  await working(ctx, record, "removing", async (at) => {
    for (const kind of [...KINDS].reverse().filter((one) => !one.lasting && only(one))) {
      const { kind: name } = kind;
      for (const key of Object.keys(record.parts[name] ?? {})) {
        // Another run took it meanwhile.
        if (record.parts[name]?.[key] === undefined) continue;
        const part = nameOf(name, key);
        at(part);
        if (!discard.includes(part) && await keeps(ctx, kind, key, record)) {
          kept.push({ part, kind: name, name: key });
        } else await takeAway(ctx, kind, key, record);
        record = await save(ctx, _id, (now) => forgotten(now, name, key), "removing");
      }
      // What an install that stopped had made, and hadn't said so.
      for (const [key, tried] of Object.entries(record.tried[name] ?? {})) {
        at(nameOf(name, key));
        const id = await kind.stray(ctx, { space, install: _id, key }, tried);
        if (id !== undefined) {
          const found = space === ORG ? tried.there : true;
          await takeAway(ctx, kind, key, {
            ...record,
            parts: withPart(record.parts, name, key, id),
            ...(tried.there.length ? { found: withPart(record.found, name, key, found) } : {}),
          });
        }
        record = await save(ctx, _id, (now) => forgotten(now, name, key), "removing");
      }
    }
  });
  return { record, kept };
}

/** Nothing of it is left but its boards. */
const gone = (ctx: Context, { _id }: Install) =>
  save(
    ctx,
    _id,
    (now) => now.state === "removed" ? undefined : { state: "removed", problem: "" },
    "removing",
  );

/**
 * Takes the plugin out of `space`, as the caller; `discard`: what they
 * changed and don't keep. The whole org's, in `*`, goes from every space that
 * uses it first, the prices of all before anything else. Nothing but prices
 * is taken from a space that was put away: those who manage it finish once
 * it's back.
 */
export async function remove(
  ctx: Context,
  name: string,
  space: string,
  { discard }: { discard?: string[] } = {},
): Promise<{ record: Install; kept: Named[] }> {
  const before = await installsOf(ctx).findOne({ _id: installId(name, space) }) as Install | null;
  if (!before || before.state === "removed") {
    throw failure("not_found", `No plugin called "${name}" is installed here.`, { public: true });
  }
  if (space === ORG) {
    // From now on no space turns it on, and its agents join no new one.
    await save(ctx, before._id, () => ({ state: "removing", problem: "", team: [] }));
    await working(ctx, before, "removing", async (at) => {
      const spaces = await spacesOf(ctx, before._id);
      at(before.title);
      for (const one of spaces) await clear(ctx, one, { only: ({ kind }) => kind === "prices" });
      const away = await putAway(ctx, spaces.map((one) => one.space));
      for (const one of spaces.filter((each) => !away.has(each.space))) {
        await gone(ctx, (await clear(ctx, one)).record);
      }
    });
  }
  const { record, kept } = await clear(ctx, before, { ...(discard ? { discard } : {}) });
  return { record: await gone(ctx, record), kept };
}
