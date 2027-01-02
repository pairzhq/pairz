/**
 * Summarizes each thread's older messages as they leave its tail, and sends
 * agents the outline and the recent messages whole (it replaces chat's
 * `history` View).
 */
/*
 * History: chat history that never outgrows the prompt, after optchat's design ("the
 * chat itself is the memory"):
 *
 * - Every shared message stays whole, forever. As it leaves the tail, a cheap
 *   model compresses it into one line (`summary`, level 0) and merges adjacent
 *   lines in pairs (levels 1, 2, …): a binary tree over the thread. A short
 *   message is its own line, two short lines are simply joined, and a
 *   conversation that stays within the tail never calls the model.
 * - An agent's tool steps (its calls and what they returned, which only it is
 *   sent) leave the tail the same way, into a tree of that agent's own in the
 *   thread, so nothing private ever merges with what others see.
 * - An agent is sent the recent messages whole (the tail) and, before them,
 *   the rest as summary lines (the outline), its own steps' among them by
 *   when they were written: fine for what's recent, coarser with age.
 *   `zoom(id, n)` opens a line into the two it was made from, down to the
 *   message or the step itself, so nothing is lost.
 * - The tail and the outline grow at their end and shrink in batches (a
 *   sawtooth), so between batches each prompt starts with the last one and
 *   reads it from the provider's prompt cache.
 * - The tail is measured by what a prompt carries for each message, in
 *   estimated tokens: its text, files' content, transcripts, images and PDFs,
 *   and agents' tool steps. Until it first overflows, every message is sent
 *   whole.
 * - While lines can't be written (the org can't spend, as the models feature's
 *   `spending` check says, or the summarizer fails), messages stay whole past
 *   the tail's maximum, and a prompt takes up to twice that of the latest,
 *   saying how many it leaves out. Once they can, the next message has them all
 *   written, each once, a page at a time; prompts change when the last one is.
 * - An agent with a window by age (`history: { maxAge }`) is sent only the
 *   lines whose newest message is in it: each line says when that was.
 */
import type { Feature } from "../../runtime/mod.ts";
import { settingsOf } from "./lib/settings.ts";

export default {
  requires: ["chat", "models"],
  async check(merged) {
    const { summarizer } = settingsOf(merged);
    if (!summarizer) throw new Error("history: set the history resource's summarizer model");
    await merged.call("models.check", { model: summarizer, port: "llm" });
  },
} satisfies Partial<Feature>;
