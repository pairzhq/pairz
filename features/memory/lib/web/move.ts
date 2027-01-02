/**
 * Moving a memory to another space (`seen.set`), as a command palette
 * step: spaces' picker (`space.pick`, by name: the spaces the person may
 * write in, but the one it was learned in), then the move. It's then
 * recalled as learned there.
 */
import type { PaletteStep } from "../../../../hosts/web/mod.ts";
import { only } from "../../../spaces/contract.ts";
import { say } from "./words.ts";
import type { Memory } from "../../collections/memory.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** A memory, short enough to say in a step's name. */
export const gist = (text: string, most = 36) =>
  text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text;

export function moveStep(memory: Pick<Memory, "_id" | "text" | "in">, call: Call): PaletteStep {
  const from = memory.in && only(memory.in);
  return {
    title: say("moveTitle", { memory: gist(memory.text) }),
    placeholder: say("findSpace"),
    note: say("moveNote"),
    view: "space.pick",
    hints: from ? { from } : {},
    pick: (space) =>
      call("seen.set", { on: "memory", id: memory._id, in: [(space as { _id: string })._id] }),
  };
}
