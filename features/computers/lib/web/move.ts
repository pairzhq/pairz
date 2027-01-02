/**
 * What the person does with one of their computers through the command
 * palette: moving it from a space to another (`computer.move`), and picking
 * one to share it with or to add one to, by spaces' picker (`space.pick`, by
 * name: the spaces they may write in, but the one it's in); and renaming it
 * (`computer.rename`), its name typed over. Moved, it gets a folder there and
 * answers as it did; its folder here stays on the machine.
 */
import type { PaletteStep } from "../../../../hosts/web/mod.ts";
import type { Reached } from "../../../spaces/contract.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export function moveStep(
  { desk, name, from, call }: { desk: string; name: string; from: string; call: Call },
): PaletteStep {
  return {
    title: `Move ${name} to…`,
    placeholder: "Find a space",
    note: "It gets a folder there, and asks as it does here. Its folder here stays on the machine.",
    view: "space.pick",
    hints: { from },
    pick: (space) => call("computer.move", { desk, to: (space as { _id: string })._id }),
  };
}

/** Picking a space (but `from`), then what's done with it. */
export const pickStep = (
  { title, from, pick }: { title: string; from?: string; pick(space: Reached): void },
): PaletteStep => ({
  title,
  placeholder: say("findSpace"),
  view: "space.pick",
  hints: from ? { from } : {},
  pick: (space) => pick(space as Reached),
});

/** A new name for a computer, typed over its old one. */
export function renameStep(
  { computer, name, call }: { computer: { _id: string }; name: string; call: Call },
): PaletteStep {
  return {
    title: say("renameTitle", { computer: name }),
    placeholder: say("renameNew"),
    value: name,
    filter: false,
    items: (search) => {
      const next = search.trim();
      if (!next || next === name) return [];
      return [{
        title: "",
        items: [{
          key: "computer:rename",
          label: say("renameTo", { name: next }),
          icon: "pencil",
          run: () => call("computer.rename", { computer: computer._id, name: next }),
        }],
      }];
    },
  };
}
