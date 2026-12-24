import type { ScheduleDef } from "pairz";

// Newer versions of the plugins brought from outside, each day: they wait for a yes.
export default { every: "24h", call: "plugin.renew", input: {} } satisfies ScheduleDef;
