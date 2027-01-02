import type { RoutineEvent } from "pairz/features/routines/contract";
import { gone } from "../lib/gone.ts";

// What a card does that may start a routine (routines' `routineEvents`), for the spaces it's for:
// those that only watch it start nothing. One that starts at a column turns on only while the
// column's there.
export default {
  "card.created": { title: "A card is added", space: "doc.own", gone },
  // Coming to say who watches it isn't a card's change: it's its workflow's, in every card at once.
  "card.updated": {
    title: "A card changes",
    space: "doc.own",
    where: { changed: { $elemMatch: { $ne: "in" } } },
    gone,
  },
} satisfies Record<string, RoutineEvent>;
