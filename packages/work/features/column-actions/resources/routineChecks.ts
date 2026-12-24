import type { RoutineCheck } from "pairz/features/routines/contract";
import { gone } from "../lib/gone.ts";

// A routine that starts at a column turns on only while the column's there.
export default { column: { gone } satisfies RoutineCheck };
