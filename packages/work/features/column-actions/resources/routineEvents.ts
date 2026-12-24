import type { RoutineEvent } from "pairz/features/routines/contract";
import { gone } from "../lib/gone.ts";

// What a card does that may start a routine (routines' `routineEvents`): one that starts at a
// column turns on only while the column's there.
export default {
  "card.created": { title: "A card is added", gone },
  "card.updated": { title: "A card changes", gone },
} satisfies Record<string, RoutineEvent>;
