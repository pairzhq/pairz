/**
 * Taking a plugin away: what it added goes, last made first, so its prices
 * go before anything else and nothing is charged meanwhile. What people did
 * with it stays (its workflows and their cards, documents, chats), and so does
 * an agent or a skill someone changed, unless they say otherwise. It needs
 * only the record, so a plugin the app doesn't offer any more goes too. The
 * record stays, saying which workflows it left, for the next install for the
 * same spaces to find.
 */
import { type Context, failure } from "pairz";
import type { Install, Named } from "../contract.ts";
import type { PartKind } from "./kinds/kind.ts";
import { forget, installsOf, save } from "./record.ts";
import { changedSince, nameOf, recorded, takeAway } from "./settle.ts";

/** What someone wrote in what the plugin added: theirs to keep when it goes. */
export async function editedOf(ctx: Context, record: Install): Promise<Named[]> {
  const edited: Named[] = [];
  for (const [kind, key] of recorded(record)) {
    if (!await keeps(ctx, kind, key, record)) continue;
    const now = await kind.read(ctx, record.parts[kind.kind]![key], record.in);
    const name = typeof now?.name === "string" ? now.name : key;
    edited.push({ part: nameOf(kind.kind, key), kind: kind.kind, name });
  }
  return edited;
}

/** Whether a part is one its people wrote in: changed, still there, and the plugin's to take. */
const keeps = async (ctx: Context, kind: PartKind, key: string, record: Install) =>
  !!kind.authored && record.found[kind.kind]?.[key] !== true &&
  await changedSince(ctx, kind, key, record) &&
  await kind.read(ctx, record.parts[kind.kind]![key], record.in) !== undefined;

/**
 * Taking it out, in `plugin.change`'s transaction: its parts, last made
 * first, but those its people wrote in, which are answered; `discard`: the
 * ones of those they don't keep.
 */
export async function removing(
  ctx: Context,
  install: string,
  { discard = [] }: { discard?: string[] },
): Promise<{ record: Install; kept: Named[] }> {
  const record = await installsOf(ctx).findOne({ _id: install }) as Install | null;
  if (record?.state !== "installed") throw notThere();
  const kept: Named[] = [];
  for (const [kind, key] of recorded(record)) {
    if (kind.lasting) continue;
    const part = nameOf(kind.kind, key);
    if (!discard.includes(part) && await keeps(ctx, kind, key, record)) {
      kept.push({ part, kind: kind.kind, name: key });
    } else await takeAway(ctx, kind, key, record);
    forget(record, kind.kind, key);
  }
  return { record: await save(ctx, { ...record, state: "removed" }), kept };
}

const notThere = () =>
  failure("not_found", "That plugin isn't installed here.", { public: true });
