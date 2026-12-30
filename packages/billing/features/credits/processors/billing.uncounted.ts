/**
 * `billing.uncounted`: an event `billing.charged` couldn't take off what's
 * left, after its last try, is kept in the log all the same: the next check
 * works out what's left again, from there.
 */
import { defineProcessor } from "pairz";
import { forget } from "../lib/standing.ts";

export default defineProcessor({
  on: "processor.failed",
  where: { processor: "billing.charged" },
  run: async (ctx) => void await forget(ctx),
});
