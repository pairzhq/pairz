/** Every day at 00:10, the days that ended roll up (`usage.close`). */
import type { ScheduleDef } from "../../../runtime/mod.ts";

export default { cron: "10 0 * * *", call: "usage.close", input: {} } satisfies ScheduleDef;
