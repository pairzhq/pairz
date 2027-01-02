import { ORG, type Seen, sees } from "pairz/features/spaces/contract";
import type { Agent } from "pairz/features/chat/contract";
import { say } from "./words.ts";

/**
 * Spaces as chat's web front end reads them (the spaces feature's
 * `space.reached`, by name): what each is called (yours is "Personal"),
 * whether the person manages one, those they manage and still use, Personal
 * first: where they make agents and add them; and whether an agent works in
 * one, and may be had to.
 */

/** A space, as `space.reached` answers: with what the person may do there. */
export type Place = {
  _id: string;
  name: string;
  kind: string;
  can?: string[];
  /** Its default responder: null for no agent. */
  agent?: string | null;
  archived?: string;
  /** The app's own: only the agents it says work there. */
  declared?: boolean;
};

/** What the person may do of what all spaces see, as `space.seeing` answers. */
export type Everywhere = { all: boolean };

/** All spaces, as a place to have an agent work: who runs the org does. */
export const everywhere = ({ all }: Everywhere): Place => ({
  _id: ORG,
  name: say("everySpace"),
  kind: "org",
  can: all ? ["manage"] : [],
});

/** What a space is called where it shows: yours is "Personal". */
export const placeName = (place: Pick<Place, "name" | "kind">) =>
  place.kind === "personal" ? say("personalSpace") : place.name;

/** Whether the person manages it. */
export const manages = (place?: Pick<Place, "can"> | null) => !!place?.can?.includes("manage");

/** The spaces the person manages, in use: Personal first, then by name. */
export const managed = <P extends Place>(places: P[]): P[] =>
  places.filter((p) => manages(p) && !p.archived).sort((a, b) =>
    Number(b.kind === "personal") - Number(a.kind === "personal") ||
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
  );

/** Whether an agent works somewhere, by its list: in a space, or in all of them. */
export const worksIn = (agent: Pick<Agent, "in">, place: Pick<Place, "_id" | "declared">) => {
  const list: Seen = agent.in ?? [];
  return place.declared || place._id === ORG ? list.includes(place._id) : sees(list, place._id);
};

/** Whether the person may change an agent: they manage every space it works in, or the org. */
export const changes = (agent: Pick<Agent, "in" | "from">, places: Place[], all: boolean) =>
  all || (!agent.from && !!agent.in?.length &&
    agent.in.every((one) => manages(places.find((p) => p._id === one))));

/**
 * Whether the person may have an agent work in one more space they manage: one of the app's, or of
 * all spaces, they always may; another, where they may change it.
 */
export const joins = (agent: Pick<Agent, "in" | "from">, places: Place[], all: boolean) =>
  !!agent.from || !!agent.in?.includes(ORG) || changes(agent, places, all);
