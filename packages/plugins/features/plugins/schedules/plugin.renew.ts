import type { ScheduleDef } from "pairz";

// Newer versions of the plugins brought from outside, each a day after the last look.
export default { every: "1h", call: "plugin.renew", input: {} } satisfies ScheduleDef;
