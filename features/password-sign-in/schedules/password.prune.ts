/** Every ten minutes, password sign-in's counters whose window is over go (`password.prune`). */
import type { ScheduleDef } from "../../../runtime/mod.ts";

export default { every: "10m", call: "password.prune", input: {} } satisfies ScheduleDef;
