/**
 * People as `@` names them in a conversation: each of its space's members by
 * a word made from their name ("Maria Santos" is `@maria-santos`), as agents
 * are by theirs. A word that's taken, by an agent there or someone of the same
 * name, is numbered (`@maria-santos-2`). A page lists them, and `chat.send`
 * reads them, from here.
 */
import type { ReadContext } from "../../../runtime/mod.ts";
import { nameOf, namesFor } from "../../spaces/contract.ts";
import type { Roster } from "./agents.ts";

/** Someone `@` names: their id, what they're called, and the word that names them. */
export type Named = { id: string; name: string; handle: string };

/** `text` as one word `@` takes: no accents, no spaces. */
const wordOf = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9_]+/g, "-").replace(/^-+|-+$/g, "");

/** The people of a space, by its `roster`, as `@` names them there. */
export async function peopleNamed(
  ctx: Pick<ReadContext, "resources" | "db">,
  { people = [], here }: Pick<Roster, "people" | "here">,
): Promise<Named[]> {
  if (!people.length) return [];
  const names = await namesFor(ctx, people);
  const taken = new Set(here);
  return [...people].sort().map((id) => {
    const word = wordOf(names[id] ?? id) || wordOf(id);
    let handle = word;
    for (let n = 2; taken.has(handle); n++) handle = `${word}-${n}`;
    taken.add(handle);
    return { id, name: nameOf(id, names), handle };
  });
}
