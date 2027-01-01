/**
 * Renaming a chat (`chat.rename`), as a command palette step: its title,
 * ready to type over, then "Rename to “…”". Every way to rename a chat, or a
 * thread under a message, comes here: its header's menu, a list's row, a
 * thread's lane, the palette.
 */
import { type MenuItem, openPalette, type PaletteStep } from "../../../../hosts/web/mod.ts";
import { LONGEST_TITLE } from "../types.ts";
import { shortened } from "./plain.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

type Renaming = {
  thread: string;
  title: string;
  call: Call;
  /** Where threads are named channels: named, it's one of them (a thread under a message isn't). */
  channel?: boolean;
};

/** A menu's item that renames it. */
export const renameItem = (o: Renaming): MenuItem => ({
  label: say("rename"),
  icon: "pencil",
  onSelect: () => openPalette(renameStep(o)),
});

export function renameStep({ thread, title, call, channel = false }: Renaming): PaletteStep {
  return {
    title: say("renameTitle", { title: shortened(title) }),
    placeholder: say("renamePlaceholder"),
    value: title,
    note: say("renameNote"),
    filter: false,
    items: (search) => {
      const next = search.replace(/\s+/g, " ").trim();
      if (!next || next === title) return [];
      const long = next.length > LONGEST_TITLE;
      return [{
        title: "",
        items: [{
          key: "chat:rename",
          label: say("renameTo", { title: shortened(next, 60) }),
          icon: "pencil",
          disabled: long,
          ...(long ? { description: say("titleAtMost", { count: LONGEST_TITLE }) } : {}),
          run: () => call("chat.rename", { thread, title: next, ...(channel ? { channel } : {}) }),
        }],
      }];
    },
  };
}
