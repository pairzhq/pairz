import type { ScheduleDef } from "../../../runtime/mod.ts";

// Asks and yeses kept the old way are kept as chat keeps them, once, as a deploy first starts.
export default {
  once: true,
  call: "computer.upgradeAsks",
  input: {},
  retries: 5,
} satisfies ScheduleDef;
