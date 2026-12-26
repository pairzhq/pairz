/**
 * What the computer's tools for agents share (`resources/tools/`): `on`,
 * which does a tool's work on a computer of the conversation's space (its
 * desk there: the space's default, or the one a tool's `computer` names),
 * asking first where it must (see lib/ask.ts); a write's preview; a file's
 * name as a path; and where a preview is made, asked before it's opened to
 * anyone (see lib/preview.ts and lib/publish.ts).
 */
import { personOf } from "../../../runtime/mod.ts";
import type { ToolContext } from "../../chat/contract.ts";
import type { Desk } from "../collections/desk.ts";
import { allowed } from "./ask.ts";
import { jobOn } from "./jobs.ts";
import type { Asked } from "./settings.ts";
import { desksIn, named } from "./where.ts";
import { appsEnvSoon } from "./app-env.ts";
import { jobEnv } from "./env.ts";
import { touch, whereAwake } from "./wake.ts";
import type { Where } from "./where.ts";
import { WORK } from "./workloads.ts";

/**
 * Which of this space's computers to use (its name): the space's default unless you say. Your context lists them.
 */
export type Computer = string;

/** What a write or an edit would do, shortly: what its person sees when they're asked. */
export const preview = (text: string, lines = 12, chars = 1200) => {
  const kept = text.split("\n").slice(0, lines).join("\n").slice(0, chars);
  return kept.length < text.length ? `${kept}\n…` : kept;
};

/** What a tool does around its work: before it's sent, and with its answer. */
export type Around = {
  before?: (where: Where) => Promise<void>;
  after?: (answer: unknown, where: Where) => Promise<unknown>;
};

/**
 * Does `work` on a computer of the conversation's space (the one `computer`
 * names, else the default): where it goes, whether it may (`asked`: what
 * kind, and what exactly), then the computer's answer (through `around`).
 */
export async function on(
  ctx: ToolContext,
  work: string,
  given: Record<string, unknown>,
  asked?: { kind: Asked; detail: string; preview?: string },
  around: Around = {},
): Promise<unknown> {
  const { computer, ...input } = given;
  // A computer that sleeps (a cloud computer) is woken first.
  const where = await whereAwake(
    ctx,
    `agent:${ctx.agent}`,
    typeof computer === "string" && computer ? computer : undefined,
  );
  if ("missing" in where) return where.missing;
  if (asked) {
    const may = await allowed(ctx, {
      desk: where.desk,
      for: where.person,
      agent: ctx.agent,
      thread: ctx.thread,
      in: where.scope.space,
      work: asked.kind,
      detail: asked.detail,
      ...(asked.preview ? { preview: asked.preview } : {}),
    });
    if (may !== true) return may;
  }
  // It was used: it stays awake a while (alongside the work, which doesn't wait on it).
  const touched = touch(ctx, where.desk.computer);
  try {
    // Jobs and shells run with the space's environment (its computers'), and what's given over it.
    const env = work === WORK.jobsStart || work === WORK.terminal
      ? await jobEnv(ctx, where.scope.space, input.env)
      : undefined;
    await around.before?.(where);
    const sent = await ctx.workers.call("computer", where.desk.computer, work, {
      ...input,
      ...(env ? { env } : {}),
      scope: where.scope,
    });
    // It may be a published app's, replaced: it's given the app's environment.
    if (work === WORK.jobsStart) await appsEnvSoon(ctx, where.scope.space);
    const answer = around.after ? await around.after(sent, where) : sent;
    // Where the space has several, an answer says which computer it came from.
    return (where.computers ?? 1) > 1 && answer && typeof answer === "object" &&
        !Array.isArray(answer)
      ? { ...answer, computer: where.desk.name ?? where.desk.computer }
      : answer;
  } finally {
    await touched;
  }
}

/** A file's name as a path in the folder: its last part, never a way out of it. */
export const nameAsPath = (name: string) => {
  const last = name.split(/[\\/]/).pop()?.trim() ?? "";
  return last && last !== "." && last !== ".." ? last : "file";
};

/** Where a preview is from, as its person reads it: ` from job web on port 5173`. */
export const fromOf = (given: { job?: string; port?: number }) =>
  `${given.job ? ` from job ${given.job}` : ""}${given.port ? ` on port ${given.port}` : ""}`;

/** The space's computer a preview of `given` is made on, as `computer.preview` picks it; or why none. */
export async function previewDesk(
  ctx: ToolContext,
  space: string,
  given: { job?: string; computer?: string },
): Promise<Desk | string> {
  const desks = await desksIn(ctx, space);
  if (given.computer) {
    const chosen = named(desks, given.computer);
    return "missing" in chosen ? chosen.missing : chosen.desk;
  }
  const running = given.job
    ? (await jobOn(ctx, desks, space, given.job, `agent:${ctx.agent}`))?.desk
    : undefined;
  return running ?? desks.find((d) => d.online) ?? desks[0] ??
    "There's no computer in this space to preview.";
}

/**
 * Asks the agent's person (or the computer's owner) before opening what
 * `desk` serves to anyone, every time: true, or what the agent is told.
 */
export async function mayOpen(
  ctx: ToolContext,
  desk: Desk,
  detail: string,
  address?: string,
): Promise<true | string> {
  const person = personOf(ctx.actor);
  if (!person) return "There's no person this work is for, so nothing to publish for.";
  return await allowed(ctx, {
    desk,
    for: person,
    agent: ctx.agent,
    thread: ctx.thread,
    ...(ctx.in ? { in: ctx.in } : {}),
    work: "publish",
    detail,
    ...(address ? { preview: address } : {}),
  });
}
