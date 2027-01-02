import type { RoutineEvent } from "pairz/features/routines/contract";
import type { Card } from "../../workflows/contract.ts";
import { gone } from "../lib/gone.ts";

// What a card does that may start a routine (routines' `routineEvents`), for the spaces it's for:
// those that only watch it start nothing. One that starts at a column turns on only while the
// column's there.
export default {
  "card.created": { title: "A card is added", space: "doc.own", gone },
  "card.updated": {
    title: "A card changes",
    // Saying who sees every card of its workflow isn't a change of the card's: it starts nothing.
    space: ({ doc, changed }) =>
      (changed as string[]).every((field) => field === "in") ? [] : (doc as Card).own,
    gone,
  },
} satisfies Record<string, RoutineEvent>;
