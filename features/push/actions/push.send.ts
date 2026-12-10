/**
 * `push.send` `{ person, notice, ttl? }`: a notification to every device the
 * person turned them on for (see lib/deliver.ts), whether or not they're
 * looking: the caller decides. Only the app's own code sends (Processors,
 * other Actions): no actor may. Unrecorded: a notice carries what someone
 * wrote.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { deliver, type Sent } from "../lib/deliver.ts";

export default defineAction({
  description: "Sends a notification to a person's devices",
  record: false,
  allow: () => false,
  run: (ctx, input: {
    /** @minLength 1 */
    person: string;
    notice: {
      /**
       * @minLength 1
       * @maxLength 200
       */
      title: string;
      /** @maxLength 1000 */
      body?: string;
      /** @maxLength 1000 */
      url?: string;
      /** @maxLength 200 */
      tag?: string;
    };
    // Seconds the push service keeps it for a device that's off (a day by default).
    /**
     * @integer
     * @minimum 0
     * @maximum 2419200
     */
    ttl?: number;
  }): Promise<Sent> => deliver(ctx, input.person, input.notice, input.ttl),
});
