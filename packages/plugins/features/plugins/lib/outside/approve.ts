/**
 * Who decides on a plugin from outside, and their yes: the org's owners and
 * admins, whoever brought it (as MCP servers' `policyOf`: where nobody runs
 * the org, those who manage the space). It's a yes to one exact copy, the one
 * they read, with the tools they named; nothing of it is offered, let alone
 * installed, before.
 */
import { type Context, forbidden, personOf } from "pairz";
import { may, ORG, orgRoleOf, runsOrg } from "pairz/features/spaces/contract";
import type { Import, ImportApproved, Picks } from "../../contract.ts";
import { appOf } from "../app.ts";
import { problemsSaid } from "../check.ts";
import { problemsOf } from "../install.ts";
import { notThere } from "../offered.ts";
import { byOf } from "../org.ts";
import { mustBeOn } from "./bring.ts";
import { refused } from "./get.ts";
import { filesIn, importsOf, picked, tidy } from "./imports.ts";
import { outsidePlugin } from "./source.ts";

/** Whether the caller runs the org. */
export async function runsIt(ctx: Context): Promise<boolean> {
  const person = personOf(ctx.actor);
  return ctx.actor?.staff === true ||
    (!!person && runsOrg(await orgRoleOf({ kind: "person", id: person }, ctx.as())));
}

/** Whether the caller decides on what's brought to a space. */
export async function approves(ctx: Context, space: string): Promise<boolean> {
  if (await runsIt(ctx)) return true;
  const someone = await ctx.as().db.collection("member").findOne({
    space: ORG,
    role: { $in: ["owner", "admin"] },
  });
  return !someone && await may(ctx, "manage", space);
}

/** An import the caller may see: they decide on it, or manage its space. To anyone else it isn't there. */
export async function importFor(ctx: Context, id: string): Promise<{
  record: Import;
  approves: boolean;
  manage: boolean;
}> {
  const record = await importsOf(ctx).findOne({ _id: id });
  const who = record && {
    approves: await approves(ctx, record.space),
    manage: await may(ctx, "manage", record.space),
  };
  if (!record || !who?.approves && !who?.manage) {
    throw notThere("No such plugin from outside here.");
  }
  return { record, ...who! };
}

/** The same, for a step only those who decide take. */
export async function deciding(ctx: Context, id: string): Promise<Import> {
  mustBeOn(ctx);
  const { record, approves } = await importFor(ctx, id);
  if (!approves) {
    throw forbidden("Only the org's owners and admins approve plugins from outside.");
  }
  return record;
}

type Named = { name: string; tools: string[] }[];

/** The tools for each of its servers and agents: those named now, else those named before for the same. */
async function picksOf(
  ctx: Context,
  files: Record<string, string>,
  before: { picks: Picks; files?: Record<string, string>; same: boolean } | undefined,
  given: { integrations?: Named; agents?: Named },
): Promise<Picks> {
  const plugin = outsidePlugin(files);
  const old = before?.files && outsidePlugin(before.files);
  const servers = plugin.manifest.integrations ?? [];
  const keys = plugin.manifest.agents ?? [];
  for (
    const [list, there] of [
      [given.integrations, servers.map(({ name }) => name)],
      [given.agents, keys],
    ] as const
  ) {
    const odd = list?.find(({ name }) => !there.includes(name));
    if (odd) throw refused("invalid", `It has nothing called "${odd.name}" to name tools for.`);
  }
  if (given.integrations?.some(({ tools }) => tools.some((tool) => !tool.trim() || tool === "*"))) {
    throw refused("invalid", "Name each tool: one its server adds later waits for its own yes.");
  }
  const { tools, kept } = appOf(ctx.describe());
  const wrong = given.agents?.flatMap((one) => one.tools)
    .find((tool) => !tools.includes(tool) || kept.includes(tool));
  if (wrong) throw refused("invalid", `An agent from outside can't have "${wrong}".`);
  const unique = (tools: string[]) => [...new Set(tools)];
  const integrations = servers.map(({ name, url }) => {
    const said = given.integrations?.find((one) => one.name === name)?.tools;
    // Those named for an address stay for it alone.
    const had = old?.manifest.integrations?.find((one) => one.url === url)?.name;
    return {
      name,
      tools: unique(
        said ?? before?.picks.integrations.find((one) => one.name === had)?.tools ?? [],
      ),
    };
  });
  const agents = keys.map((name) => ({
    name,
    tools: unique(
      given.agents?.find((one) => one.name === name)?.tools ??
        before?.picks.agents.find((one) => one.name === name)?.tools ?? [],
    ),
  }));
  return { integrations, agents, times: before?.same ? before.picks.times + 1 : 1 };
}

/**
 * Says yes to the copy whose hash is `digest`: what waits, or the approved one
 * again, to name other tools. Refused when that isn't what's there any more,
 * and when it couldn't be installed.
 */
export async function approve(
  ctx: Context,
  id: string,
  digest: string,
  given: { integrations?: Named; agents?: Named },
): Promise<ImportApproved> {
  const record = await deciding(ctx, id);
  const { waiting, approved, gone } = record;
  if (gone) throw refused("gone", "Its source took it down: nobody approves it now.");
  const copy = [waiting, approved].find((one) => one?.digest === digest);
  const files = copy && await filesIn(ctx, id, digest);
  if (!copy || !files) {
    throw refused("changed", "It isn't the one you read any more: read what's there now first.");
  }
  const picks = await picksOf(
    ctx,
    files,
    approved && {
      picks: approved.picks,
      files: await filesIn(ctx, id, approved.digest),
      same: approved.digest === digest,
    },
    given,
  );
  const problems = await problemsOf(ctx, outsidePlugin(picked(files, picks)));
  if (problems.length) {
    throw refused("invalid", `It can't be installed here:\n${problemsSaid(problems)}`);
  }
  const { digest: _, version, source, license, left, scripts, by, at } = copy;
  const yes: ImportApproved = {
    digest,
    version,
    source,
    ...(license ? { license } : {}),
    left,
    scripts,
    by,
    at,
    picks,
    yes: { by: byOf(ctx), at: new Date().toISOString() },
  };
  const title = outsidePlugin(files).manifest.title;
  // Only if it's still there: another copy may have come meanwhile, which nobody has read.
  const where = copy === waiting
    ? { "waiting.digest": digest }
    : { "approved.digest": digest, "approved.picks.times": approved!.picks.times };
  const { matchedCount } = await importsOf(ctx).updateOne({ _id: id, ...where }, {
    $set: { approved: yes, title },
    ...(copy === waiting ? { $unset: { waiting: "" } } : {}),
  });
  if (!matchedCount) {
    throw refused("changed", "It isn't the one you read any more: read what's there now first.");
  }
  await tidy(ctx, await importsOf(ctx).findOne({ _id: id }) ?? undefined, id);
  return yes;
}
