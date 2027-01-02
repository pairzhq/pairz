/**
 * What lists and pages of things say about spaces, in their Views: whose things one lists, the
 * spaces its reader is in, what each is called, where they may make something, and where the page
 * of a thing goes back to. Each read is live, as any in a View.
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import type { Verb } from "./reach.ts";
import { ALL, type Seen, sees, spacesOn } from "./seen.ts";

/** A space as its reader reaches it (`space.reached`): what it is, and what they may do there. */
export type Place = {
  _id: string;
  name: string;
  kind: string;
  owner?: string;
  archived?: string;
  can?: string[];
};

/** What a space is called where it shows: yours is "Personal". */
export const placeName = (place: Pick<Place, "name" | "kind">): string =>
  place.kind === "personal" ? "Personal" : place.name;

/** Whether its reader may do something in a space that's in use. */
export const mayIn = (place: Place | undefined, verb: Verb): boolean =>
  !!place?.can?.includes(verb) && !place.archived;

/**
 * What a place's tab is of: the page it's on (`place`: a space's, or `*`, the org's), and whose
 * things it lists (`from`): that place's, or a space's, picked on the org's page.
 */
export function tabOf(
  item: { _id?: string },
  { hints }: Pick<ViewContext, "hints">,
): { place: string; from: string } {
  const place = item._id ?? (typeof hints.in === "string" ? hints.in : "");
  return { place, from: place === ALL && typeof hints.space === "string" ? hints.space : place };
}

/** The spaces someone is in, and whether they say what all spaces see (`all`: they run the org). */
export type Around = { places: Place[]; all: boolean };

/** Those of whoever a View is drawn for; undefined while it's read. */
export function aroundOf({ db }: Pick<ViewContext, "db">): Around | undefined {
  const places = db.collection("space").query<Place[]>("reached", {}).value;
  const seeing = db.collection("space").query<{ all: boolean }>("seeing", {}).value;
  return places && seeing && { places, all: seeing.all };
}

/**
 * Whether they may make something on a place's page: a space's, where they may there; the org's
 * (`*`), where they may in some space, as it's made for those they say (`SeenPick`).
 */
export const makesAt = ({ places, all }: Around, place: string, verb: Verb = "write"): boolean =>
  place === ALL
    ? all || places.some((p) => p.kind !== "personal" && mayIn(p, verb))
    : mayIn(places.find((p) => p._id === place), verb);

/**
 * Where the page of something with this list goes back to: where its reader came from (`asked`),
 * when it's seen there; else a space of theirs on the list, or the org, when all spaces see it.
 */
export function backTo(list: Seen, asked: unknown, places: Place[]): string | undefined {
  const theirs = places.filter((p) => sees(list, p._id));
  if (asked === ALL || theirs.some((p) => p._id === asked)) return asked as string;
  const named = spacesOn(list);
  return theirs.find((p) => named.includes(p._id))?._id ?? (list.includes(ALL) ? ALL : undefined);
}
