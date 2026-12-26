/**
 * A computer came: it's online (at every desk it has), told its secret if it
 * hasn't been (and its code is spent), and says what machine it is: named
 * what its person called it, here or on it (`connect --name`), else after
 * the machine. When the app's release (`downloads`) is newer than its
 * program, and has its platform's binary, it's offered that: it updates
 * itself, and comes again as it. The jobs on it whose agents are told when
 * they end are waited on again (`computer.watch`): a wait it went offline
 * during, or a deploy cut, goes on. Apps published from it are given their
 * environment, changed while it was away (see lib/app-env.ts).
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import type { Job } from "../collections/job.ts";
import type { Preview } from "../collections/preview.ts";
import { appsEnvSoon } from "../lib/app-env.ts";
import { jobTimer } from "../lib/job-call.ts";
import { mirror } from "../lib/desks.ts";
import { failed } from "../lib/failed.ts";
import { offerUpdate } from "../lib/update.ts";
import { type Enrolled, type Failed, type Info, WORK } from "../lib/workloads.ts";

export default defineAction({
  // Open: fields besides `id` pass, as they always have.
  run: async (ctx, input: { id: string; [field: string]: unknown }) => {
    const computers = ctx.db.collection<Computer>("computer");
    const known = await computers.findOne({ _id: input.id });
    if (!known) return null;
    if (known.pending) {
      const told = await ctx.workers.call<Record<string, unknown> | Failed>(
        "computer",
        input.id,
        WORK.enrolled,
        { id: input.id, secret: known.pending } satisfies Enrolled,
      );
      // Not kept: it's told again when it next comes.
      if (failed(told)) throw failed(told);
      await computers.updateOne({ _id: input.id }, { $unset: { pending: "" } });
      await ctx.db.collection("enrollment").deleteMany({ computer: input.id });
    }
    const info = await ctx.workers.call<Info | Failed>("computer", input.id, WORK.info, {});
    const said = failed(info) ? undefined : info as Info;
    const now = {
      online: true,
      seen: new Date().toISOString(),
      ...(said ? { info: said } : {}),
      ...(known.name || !said ? {} : { name: said.name ?? said.hostname }),
    };
    await computers.updateOne({ _id: input.id }, { $set: now });
    // Every space it's in shows it.
    await mirror(ctx, input.id, now);
    for (
      const job of await ctx.db.collection<Job>("job").find({
        computer: input.id,
        ended: { $exists: false },
      })
    ) {
      await ctx.schedule("computer.watch", { job: job._id }, {
        at: Date.now(),
        id: jobTimer(job._id),
      });
    }
    const apps = await ctx.db.collection<Preview>("preview").find({
      computer: input.id,
      name: { $exists: true },
    });
    for (const space of new Set(apps.map((app) => app.space))) await appsEnvSoon(ctx, space);
    // Older than the app's release: offered it, it updates itself and comes again as it.
    if (said) await offerUpdate(ctx, "computer", input.id, said);
    return null;
  },
});
