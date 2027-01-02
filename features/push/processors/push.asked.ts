/**
 * When an agent asks for a person's yes (an `approval` they answer), and no
 * tab of theirs shows the app: "<agent> asks for your yes", with what it
 * would do. Tapping it opens its chat; another from the same chat replaces
 * it on the device (its tag). Added to an app, it starts at the log's end,
 * and skips what's older than a few minutes (after downtime, late news is
 * noise). It runs on the feature's own grant: whoever's event it is, it reads
 * the devices and the tabs, which no actor reads.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import { threadPath } from "../../chat/contract.ts";
import { deliver, fresh, gist, looking, nameOf } from "../lib/deliver.ts";

type Ask = {
  owner?: string;
  agent?: string;
  thread?: string;
  in?: string;
  text?: string;
  detail?: string;
  answer?: unknown;
};

const askedProcessor: ProcessorDef = {
  on: "approval.created",
  as: "push",
  start: "now",
  run: async (ctx, event) => {
    const ask = (event.data as { doc?: Ask }).doc;
    if (!ask?.owner || !ask.thread || !fresh(event)) return;
    if (await looking(ctx, ask.owner)) return;
    const agent = ask.agent ? await nameOf(ctx, ask.agent) : undefined;
    await deliver(ctx, ask.owner, {
      title: agent ? `${agent} asks for your yes` : "An agent asks for your yes",
      body: gist(ask.text ?? ask.detail),
      url: threadPath(ask.thread, ask.in),
      tag: `ask:${ask.thread}`,
    }, 3600);
  },
};

export default askedProcessor;
