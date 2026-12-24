/**
 * An import as people read it before they say yes: all its instructions and
 * files, with what nobody would see in sight, where it's from, what it
 * reaches, what was left out, and, beside an approved one, what's different.
 */
import type { Context } from "pairz";
import { namesFor } from "pairz/features/spaces/contract";
import type {
  Import,
  ImportChange,
  ImportCopy,
  Imported,
  ImportFile,
  ImportListed,
  ImportRead,
  Picks,
} from "../../contract.ts";
import { appOf } from "../app.ts";
import { problemsOf } from "../install.ts";
import { refused } from "./get.ts";
import { hiddenIn, inSight } from "./hidden.ts";
import { filesIn, picked, sameFiles } from "./imports.ts";
import { outsidePlugin, pageOf } from "./source.ts";

const personIn = (by: string) => /^person:(.+)$/.exec(by)?.[1];

/** What people are called, by who did it (`person:ana`); nothing, for the app itself. */
async function namesOf(ctx: Context, all: (string | undefined)[]) {
  const people = [...new Set(all.flatMap((by) => by && personIn(by) || []))];
  const names = await namesFor(ctx, people).catch(() => ({} as Record<string, string>));
  return (by: string) => {
    const person = personIn(by);
    return person ? names[person] ?? person : "";
  };
}

/** Imports as a list shows them. */
export async function listedImports(ctx: Context, records: Import[]): Promise<ImportListed[]> {
  const nameOf = await namesOf(ctx, records.map((one) => (one.waiting ?? one).by));
  const spaces = await ctx.as().db.collection<{ _id: string; name?: string }>("space").find({
    _id: { $in: [...new Set(records.map(({ space }) => space))] },
  });
  return records.map((record) => {
    const { _id, plugin, title, space, at, waiting, approved, problem, gone } = record;
    const copy = (waiting ?? approved)!;
    return {
      import: _id,
      plugin,
      title,
      space,
      where: spaces.find((one) => one._id === space)?.name ?? "",
      by: copy.by,
      byName: nameOf(copy.by),
      at: waiting?.at ?? at,
      page: pageOf(copy.source),
      state: waiting ? approved ? "newer" : "waiting" : "approved",
      version: copy.version,
      ...(problem ? { problem } : {}),
      ...(gone ? { gone } : {}),
    };
  });
}

const fileOf = (path: string, text: string): ImportFile => {
  const hidden = hiddenIn(text);
  return {
    path,
    text: inSight(text),
    ...(Object.keys(hidden).length ? { hidden } : {}),
  };
};

/** One copy whole; `picks`: the tools named for it. */
async function readOf(
  ctx: Context,
  copy: ImportCopy,
  files: Record<string, string>,
  byName: string,
  picks: Picks = { integrations: [], agents: [], times: 1 },
): Promise<ImportRead> {
  const plugin = outsidePlugin(picked(files, picks));
  const { description, maker, integrations = [], agents = [] } = plugin.manifest;
  const { digest, version, source, license, left, scripts, at } = copy;
  return {
    digest,
    version,
    source,
    page: pageOf(source),
    ...(license ? { license } : {}),
    ...(description ? { description } : {}),
    ...(maker ? { maker } : {}),
    left,
    scripts,
    at,
    byName,
    files: Object.entries(files).filter(([path]) => path !== "plugin.json")
      .map(([path, text]) => fileOf(path, text)),
    agents: agents.map((key) => ({
      key,
      name: plugin.agents[key].name,
      ...(plugin.agents[key].description ? { description: plugin.agents[key].description } : {}),
    })),
    integrations,
    problems: (await problemsOf(ctx, plugin)).map(({ at, message }) => `${at}: ${message}`),
  };
}

/** Each file that isn't as it was, what its manifest says of its servers as one of them. */
function changesOf(was: Record<string, string>, now: Record<string, string>): ImportChange[] {
  if (sameFiles(was, now)) return [];
  const servers = (files: Record<string, string>) =>
    JSON.stringify(JSON.parse(files["plugin.json"]).integrations ?? [], null, 2);
  const both = [was, now].map((files) => ({ ...files, "plugin.json": servers(files) }));
  const paths = [...new Set(both.flatMap((files) => Object.keys(files)))].sort();
  return paths.flatMap((path): ImportChange[] => {
    const [old, its] = both.map((files) => (files as Record<string, string>)[path]);
    if (old === its) return [];
    if (old === undefined) return [{ path, is: "new" }];
    return [{ path, is: its === undefined ? "gone" : "changed", was: inSight(old) }];
  });
}

/** An import whole, for whoever decides on it or manages its space. */
export async function readImport(
  ctx: Context,
  record: Import,
  who: { approves: boolean; manage: boolean },
): Promise<Imported> {
  const { _id, waiting, approved } = record;
  const [listed] = await listedImports(ctx, [record]);
  const nameOf = await namesOf(ctx, [waiting?.by, approved?.by, approved?.yes.by]);
  const next = waiting && await filesIn(ctx, _id, waiting.digest);
  const now = approved && await filesIn(ctx, _id, approved.digest);
  if (!next && !now) {
    throw refused("changed", "Its files aren't the ones that were brought: bring it again.");
  }
  const app = appOf(ctx.describe());
  return {
    ...listed,
    ...who,
    ...(next ? { waiting: await readOf(ctx, waiting!, next, nameOf(waiting!.by)) } : {}),
    ...(now
      ? {
        approved: {
          ...await readOf(ctx, approved!, now, nameOf(approved!.by), approved!.picks),
          picks: approved!.picks,
          yesName: nameOf(approved!.yes.by),
          yesAt: approved!.yes.at,
        },
      }
      : {}),
    ...(next && now ? { changes: changesOf(now, next) } : {}),
    tools: app.tools.filter((tool) => !app.kept.includes(tool)).sort(),
  };
}
