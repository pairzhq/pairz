/**
 * When a message is to a person (in its `to`), and no tab of theirs shows the
 * app: an agent's reply in a chat they left (its answer is to whoever wrote
 * last), a person writing to them, a mention. Never what they may not read, their own, an agent's
 * private step, or what stands where a reply went elsewhere (it says
 * nothing). Tapping it opens its chat; another from the same chat replaces
 * it on the device (its tag). Added to an app, it starts at the log's end,
 * and skips what's older than a few minutes (after downtime, late news is
 * noise). It runs on the feature's own grant: whoever's event it is, it reads
 * the devices and the tabs, which no actor reads.
 */
import type { ProcessorDef } from "../../../runtime/mod.ts";
import { threadPath } from "../../chat/contract.ts";
import { deliver, fresh, gist, looking, nameOf } from "../lib/deliver.ts";

type Said = {
  thread?: string;
  in?: string;
  from?: string;
  to?: string[];
  text?: string;
  private?: boolean;
  files?: { name: string }[];
};

const messageProcessor: ProcessorDef = {
  on: "message.created",
  where: { "doc.private": { $ne: true }, "doc.to.0": { $exists: true } },
  as: "push",
  start: "now",
  key: (event) => String((event.data as { doc?: Said }).doc?.thread ?? ""),
  run: async (ctx, event) => {
    const m = (event.data as { doc?: Said }).doc;
    if (!m?.thread || !m.from || !m.to?.length || m.private || !fresh(event)) return;
    const words = gist(m.text) || m.files?.map((f) => f.name).join(", ");
    if (!words) return;
    const sender = await nameOf(ctx, m.from);
    for (const person of new Set(m.to)) {
      if (person === m.from || await looking(ctx, person)) continue;
      // Written to someone who can't read it (`to`, as code sends it): not told.
      const theirs = ctx.as({ kind: "person", id: person }).db.collection("message");
      if (!await theirs.findOne({ _id: event.data._id })) continue;
      await deliver(ctx, person, {
        title: sender,
        body: words,
        url: threadPath(m.thread, m.in),
        tag: `chat:${m.thread}`,
      });
    }
  },
};

export default messageProcessor;
