/**
 * Making a preview of what a space's computer serves (see
 * collections/preview.ts), for `computer.preview` and, through the
 * `preview` tool, an agent working for a person: the port a job serves
 * (`port`; else the job's, or the first it listens on), on a computer of the
 * space (`desk`, one of the space's, or `computer`, by its name or id; else
 * the job's, whichever runs it; else one online first, as agents pick), at
 * `https://<label>.<domain>/` on every preview domain. Where many orgs are
 * served, its label is claimed for the org (its `directory` resource's
 * `claimName`), so its requests come here. Only who may work in the space
 * makes one. Platform staff make none on a computer that isn't theirs
 * (their agent can, its owner asked first). `in` is the space; a person's
 * own Personal space when they give none.
 */
import { type Context, personOf } from "../../../runtime/mod.ts";
import type { Desk } from "../collections/desk.ts";
import type { Preview } from "../collections/preview.ts";
import { fail, hostsOf } from "./claims.ts";
import { failed } from "./failed.ts";
import { previewUrl } from "./preview-url.ts";
import { notStaffOn } from "./publish.ts";
import { settingsOf } from "./settings.ts";
import { jobOn } from "./jobs.ts";
import { desksIn, isSpace, named, NO_ONE_SPACE } from "./where.ts";
import { type Job, WORK } from "./workloads.ts";
import { must } from "../../spaces/contract.ts";

/** Previews' settings, or why there are none. */
export function previewsOf(ctx: Context) {
  const previews = settingsOf(ctx).previews;
  if (!previews) throw fail("This app doesn't serve previews (the computers resource's previews).");
  return previews;
}

/** A new preview's label: ten random letters and digits, then `-preview`. */
function newLabel() {
  const letters = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return `${Array.from(bytes, (b) => letters[b % letters.length]).join("")}-preview`;
}

/** The space asked for: given, else the person's own (an agent always says which). */
export async function spaceOf(ctx: Context, given: string | undefined): Promise<string> {
  if (given) return given;
  if (ctx.actor?.kind !== "person") throw fail("Which space?");
  return (await ctx.call<{ space: string }>("space.personal", {})).space;
}

/** What a preview is made of, as `computer.preview` takes it. */
export type PreviewInput = {
  in?: string;
  desk?: string;
  computer?: string;
  job?: string;
  port?: number;
  visibility?: "members" | "link";
};

/** Makes a preview (see `computer.preview`): its address, and its label. */
export async function makePreview(
  ctx: Context,
  input: PreviewInput,
): Promise<{ url: string; label: string }> {
  const settings = previewsOf(ctx);
  const person = personOf(ctx.actor);
  if (!person) throw fail("A preview is made for a person.", "forbidden");
  const where = await spaceOf(ctx, input.in);
  if (!isSpace(where, ctx)) throw fail(NO_ONE_SPACE);
  await must(ctx, "write", where, "You can't work in this space.");
  // The computer named; else the job's (whichever runs it); else one online first, else the
  // space's own (asleep, it wakes when asked).
  const desks = await desksIn(ctx, where);
  let who = ctx.actor?.kind === "agent" ? `agent:${ctx.actor.id}` : `person:${person}`;
  let found: Desk | undefined;
  let located: Job | undefined;
  if (input.computer) {
    const chosen = named(desks, input.computer);
    if ("missing" in chosen) throw fail(chosen.missing, "not_found");
    found = chosen.desk;
  } else if (input.desk) {
    found = desks.find((d) => d._id === input.desk);
  } else if (input.job) {
    const on = await jobOn(ctx, desks, where, input.job, who);
    found = on?.desk;
    located = on?.job;
  }
  const desk = found ?? (input.desk ? undefined : desks.find((d) => d.online) ?? desks[0]);
  if (!desk) {
    throw fail(
      input.desk
        ? "That computer isn't in this space."
        : "There's no computer in this space to preview.",
      input.desk ? "not_found" : "invalid",
    );
  }
  await notStaffOn(ctx, desk.computer);
  let port = input.port;
  let job: Job | undefined = located;
  if (located) {
    who = located.who;
    port ??= located.port ?? located.ports?.[0];
  } else if (input.job) {
    if (!desk.online) {
      throw fail(`${desk.name ?? "This space's computer"} is offline: give the port instead.`);
    }
    const scope = { space: where, folder: desk.folder, who };
    const jobs = await ctx.workers.call<Job[]>("computer", desk.computer, WORK.jobsList, {
      scope,
      all: true,
    });
    const error = failed(jobs);
    if (error) throw error;
    job = jobs.find((j) => j.id === input.job) ?? jobs.find((j) => j.name === input.job);
    if (!job) throw fail(`There's no job "${input.job}" in this space.`, "not_found");
    who = job.who;
    port ??= job.port ?? job.ports?.[0];
  }
  if (!port) {
    throw fail(
      job
        ? `Job "${job.name}" says no port, and listens on none yet: which port does it serve?`
        : "Which port? Give the port it serves, or the job that serves it.",
    );
  }
  const label = newLabel();
  // Where many orgs are served, its label is the org's on every domain, so its requests reach
  // this runtime.
  await hostsOf(ctx).claimName?.(label, { preview: label });
  const made: Preview = {
    _id: label,
    computer: desk.computer,
    space: where,
    folder: desk.folder,
    who,
    port,
    ...(job ? { job: job.id } : {}),
    // What it serves, by its job's name: what a space's Apps call it.
    ...(job?.name && job.name !== job.id ? { title: job.name } : {}),
    by: person,
    visibility: input.visibility ?? "members",
    at: new Date().toISOString(),
  };
  await ctx.as().db.collection<Preview>("preview").insertOne(made);
  return { url: previewUrl(settings.domain, label), label };
}
