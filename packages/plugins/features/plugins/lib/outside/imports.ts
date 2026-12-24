/**
 * What's kept of the plugins brought from outside: each one's record
 * (`pluginImport`) and the copies of its files (`pluginCopy`), as the system,
 * for Actions that asked who may. A copy never changes: another version is
 * another copy, which waits beside the approved one, and the tools whoever
 * approved it named (`picks`) are kept apart from its files, and written into
 * them only as it's read to be installed.
 */
import type { Context, TransactionScope } from "pairz";
import { ORG } from "pairz/features/spaces/contract";
import type { Import, ImportApproved, Picks } from "../../contract.ts";
import type { Plugin } from "../plugin.ts";
import { hashOf, installsOf, plain } from "../record.ts";
import { settingsOf } from "./get.ts";
import { outsidePlugin } from "./source.ts";

type Files = Record<string, string>;
type CopyDoc = {
  _id: string;
  import: string;
  files: { path: string; text: string }[];
  at: string;
};

export const importsOf = (ctx: Context) => ctx.as().db.collection<Import>("pluginImport");
const copiesOf = (ctx: Context) => ctx.as().db.collection<CopyDoc>("pluginCopy");

type Db = TransactionScope["db"];

const copyId = (id: string, digest: string) => `${id}#${digest}`;

/** Keeps a copy's files, by their hash, and says it: written again, they're as they were. */
export async function keep(db: Db, id: string, files: Files): Promise<string> {
  const digest = await hashOf(files);
  await db.collection<CopyDoc>("pluginCopy").updateOne({ _id: copyId(id, digest) }, {
    $set: {
      import: id,
      files: Object.entries(files).map(([path, text]) => ({ path, text })),
      at: new Date().toISOString(),
    },
  }, { upsert: true });
  return digest;
}

/** A copy's files, when they're the ones its hash is of. */
export async function filesIn(
  ctx: Context,
  id: string,
  digest: string,
): Promise<Files | undefined> {
  const doc = await copiesOf(ctx).findOne({ _id: copyId(id, digest) });
  if (!doc) return undefined;
  const files = Object.fromEntries(doc.files.map(({ path, text }) => [path, text]));
  return await hashOf(files) === digest ? files : undefined;
}

/**
 * Changes a record, and drops the copies no part of it is of any more, in one commit, so of two
 * changes at once neither drops the copy the other brought. The record as it is then.
 */
export async function changed(
  ctx: Context,
  id: string,
  change: (imports: ReturnType<typeof importsOf>, db: Db) => Promise<unknown>,
): Promise<Import | undefined> {
  return await ctx.as().transaction(async ({ db }) => {
    const imports = db.collection<Import>("pluginImport");
    await change(imports, db);
    const record = await imports.findOne({ _id: id }) ?? undefined;
    const kept = [record?.approved, record?.waiting].flatMap((copy) =>
      copy ? [copyId(id, copy.digest)] : []
    );
    await db.collection("pluginCopy").deleteMany({ import: id, _id: { $nin: kept } });
    return record;
  });
}

/** A copy's files with the tools named for its servers and its agents written in. */
export function picked(files: Files, { integrations, agents, times }: Picks): Files {
  const manifest = JSON.parse(files["plugin.json"]);
  const version = times > 1
    ? `${manifest.version}${manifest.version.includes("-") ? "." : "-"}${times}`
    : manifest.version;
  const toolsOf = (list: Picks["agents"], name: string) =>
    list.find((one) => one.name === name)?.tools ?? [];
  const out: Files = {
    ...files,
    "plugin.json": `${
      JSON.stringify(
        {
          ...manifest,
          version,
          ...(manifest.integrations
            ? {
              integrations: manifest.integrations.map((one: { name: string }) => ({
                ...one,
                tools: toolsOf(integrations, one.name),
              })),
            }
            : {}),
        },
        null,
        2,
      )
    }\n`,
  };
  for (const { name, tools } of agents) {
    const path = `agents/${name}.md`;
    if (!tools.length || !Object.hasOwn(files, path)) continue;
    out[path] = files[path].replace(/^---\n/, () => `---\ntools: [${tools.join(", ")}]\n`);
  }
  return out;
}

/** The approved copy as a plugin to install; none when its files aren't those that were approved. */
export async function pluginFrom(
  ctx: Context,
  { _id }: Pick<Import, "_id">,
  { digest, picks }: Pick<ImportApproved, "digest" | "picks">,
): Promise<Plugin | undefined> {
  const files = await filesIn(ctx, _id, digest);
  if (files) return outsidePlugin(picked(files, picks));
  console.warn(`The files of ${_id} aren't the ones that were approved: it isn't offered.`);
  return undefined;
}

/**
 * The plugins brought to a space and approved, or the one called `name`: nothing else is offered.
 * One its source took down goes on where it's installed, and isn't installed any more.
 */
export async function brought(ctx: Context, space: string, name?: string): Promise<Plugin[]> {
  // Turned off, none is offered: those that are installed only go.
  if (space === ORG || !settingsOf(ctx)) return [];
  const records = await importsOf(ctx).find({ space, ...(name ? { plugin: name } : {}) });
  const there = records.some((one) => one.gone)
    ? (await installsOf(ctx.as()).find({ space, state: { $ne: "removed" } })).map(({ _id }) => _id)
    : [];
  const all = await Promise.all(
    records.map((one) =>
      one.approved && (!one.gone || there.includes(one._id))
        ? pluginFrom(ctx, one, one.approved)
        : undefined
    ),
  );
  return all.filter((one) => one !== undefined);
}

/** Whether two copies hold the same, whichever commit each is from. */
export function sameFiles(one: Files, other: Files): boolean {
  const bare = (files: Files) =>
    plain({ ...files, "plugin.json": { ...JSON.parse(files["plugin.json"]), version: "" } });
  return bare(one) === bare(other);
}
