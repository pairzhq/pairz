/** Every ten minutes, what's past goes: codes, links and counters (`email.prune`). */
import type { ScheduleDef } from "../../../runtime/mod.ts";

export default { every: "10m", call: "email.prune", input: {} } satisfies ScheduleDef;
