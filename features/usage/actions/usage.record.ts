/**
 * `usage.record`: an app's own use (an API call, a tool's), rated and
 * appended to the ledger. Run inline, in the caller's job: the record rides
 * its next write and is kept even if the job fails.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { recordUse, type Use } from "../lib/use.ts";

export default defineAction({
  description: "Records a use in the ledger, rated",
  record: false,
  run: (ctx, input: {
    meter: string;
    subject: string;
    catalog?: string;
    quantities: Record<string, number>;
    tags?: Record<string, string>;
    at?: string;
  }) => recordUse(ctx, input as Use),
});
