/**
 * Where a conversation shows on the page, and who sees it there. Its place
 * (`placeIn`) is where what's in it is: that's what's asked with. Its page is
 * in a space (`?in=`): its own; or, when more than one sees it, the one its
 * reader came from, else the org, when that's all of them.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { ALL, GUESTS, ORG, runsOrg, spaceAt } from "../../../spaces/contract.ts";
import type { Thread } from "../../collections/thread.ts";
import { placeIn } from "../chat-of.ts";

/** The page a place is on: its space, or the org's. None: several spaces see it, and neither says. */
export const pageAt = (place?: string): string | undefined =>
  place === ALL || place === GUESTS ? ORG : spaceAt(place);

/** The page a conversation shows in, for a reader who's at `here`. */
export const pageIn = (
  thread: Pick<Thread, "_id" | "in"> | null | undefined,
  here?: string,
): string | undefined => spaceAt(placeIn(thread)) ?? here ?? pageAt(placeIn(thread));

/** Where a conversation opens: its address, in the space it shows in (`?in=`). */
export const threadPath = (thread: string, at?: string): string => {
  const page = pageAt(at);
  return `/thread/${encodeURIComponent(thread)}${page ? `?in=${encodeURIComponent(page)}` : ""}`;
};

/** Whether the reader may add a channel at `place`: in a space they're in; for all, who runs the org. */
export const mayAdd = (ctx: ViewContext<ReactNode>, place: string): boolean =>
  place !== ORG || ctx.hints.staff === true ||
  runsOrg(
    ctx.db.collection<{ role: string }>("member").findOne({
      _id: `${ORG}|person:${ctx.viewer?.name ?? ""}`,
    }).value?.role,
  );
