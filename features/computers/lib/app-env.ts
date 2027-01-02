/**
 * A published app's environment (see collections/envVar.ts). An app is a job
 * on its space's computer, which starts with what computers get: published,
 * it's given all of the space's variables and its own over them
 * (`computer.jobs.env`), and unpublished, only what computers get again.
 *
 * It's given its environment as it's published, and again soon after
 * (`computer.apps.env`) the environment changes, its computer comes, or a job
 * starts in its space: it may be the app's, replaced. One it changes nothing
 * for goes on; another starts again with it.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { Seen } from "../../spaces/contract.ts";
import type { Desk } from "../collections/desk.ts";
import type { Preview } from "../collections/preview.ts";
import { envOf } from "./env.ts";
import { has } from "./env-places.ts";
import { failed } from "./failed.ts";
import { settingsOf } from "./settings.ts";
import { type Info, type Job, type JobsEnvInput, WORK } from "./workloads.ts";

/** How soon apps are given it after what calls for it: changes made together, once. */
const SOON_MS = 2_000;

/** Has a space's published apps given their environment in a while (`after`, ms). */
export async function appsEnvSoon(ctx: Context, space: string, after = SOON_MS): Promise<void> {
  if (!settingsOf(ctx).publish) return;
  await ctx.as().schedule("computer.apps.env", { in: space, after }, {
    at: Date.now() + after,
    id: `computer.apps.env:${space}`,
  });
}

/** The same, for the apps of every space that has (or had) a variable, by its lists. */
export async function appsEnvOf(ctx: Context, ...lists: Seen[]): Promise<void> {
  if (!settingsOf(ctx).publish) return;
  const apps = await ctx.as().db.collection<Preview>("preview").find(
    { name: { $exists: true } },
    { projection: { space: 1 } },
  );
  for (const space of new Set(apps.map((app) => app.space))) {
    if (lists.some((list) => has(list, space))) await appsEnvSoon(ctx, space);
  }
}

/** The job that serves an app: the one on its port (it may have been replaced), else its own. */
async function jobOf(ctx: Context, app: Preview): Promise<Job | undefined> {
  const jobs = await ctx.workers.call<Job[]>("computer", app.computer, WORK.jobsList, {
    scope: { space: app.space, folder: app.folder, who: app.who },
    all: true,
  });
  const error = failed(jobs);
  if (error) throw error;
  return jobs.find((j) => j.running && (j.port === app.port || j.ports?.includes(app.port))) ??
    // Stopped, it isn't the app's any more; one kept is on its way up again.
    jobs.find((j) => j.id === app.job && (j.running || j.keep));
}

/**
 * Gives `app` its environment, as it is now. It answers the app, with the job that serves it now;
 * else why it didn't: `offline` (it's given when its computer comes), `outdated` (its program is
 * older than that work: when it's updated, and so comes again), or `no job` (nothing serves it).
 */
export async function giveEnv(
  ctx: Context,
  app: Preview,
): Promise<Preview | "offline" | "outdated" | "no job"> {
  const system = ctx.as().db;
  const desk = await system.collection<Desk>("desk")
    .findOne({ computer: app.computer, in: app.space });
  if (!desk?.online) return "offline";
  if (!(desk.info as Info | undefined)?.serves?.includes(WORK.jobsEnv)) return "outdated";
  const job = await jobOf(ctx, app);
  if (!job) return "no job";
  const now = { ...app, job: job.id, who: job.who };
  if (now.job !== app.job || now.who !== app.who) {
    await system.collection<Preview>("preview").updateOne({ _id: app._id }, {
      $set: { job: now.job, who: now.who },
    });
  }
  const answer = await ctx.workers.call(
    "computer",
    app.computer,
    WORK.jobsEnv,
    {
      scope: { space: app.space, folder: app.folder, who: now.who },
      id: now.job,
      env: await envOf(ctx, app.space, app.name ? { app: app._id } : { computers: true }),
    } satisfies JobsEnvInput,
  );
  const error = failed(answer);
  if (error) throw error;
  return now;
}
