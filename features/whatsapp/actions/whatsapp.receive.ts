/**
 * `whatsapp.receive`: a delivery Meta signed, to a number's webhook (see
 * actions/whatsapp.number.ts, and lib/hook.ts, which checked it).
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import type { WhatsAppNumber } from "../collections/whatsapp_number.ts";
import type { WhatsAppSecret } from "../collections/whatsapp_secret.ts";
import { inboundOf, undeliveredOf } from "../lib/payload.ts";
import { connected } from "../lib/number.ts";
import { numbersOf } from "../lib/settings.ts";
import { same } from "../lib/signature.ts";

/** The number's credentials: one the app declares, or a connected number's. */
async function credentials(ctx: Context, number: string) {
  const declaredNumbers = numbersOf(ctx);
  if (Object.hasOwn(declaredNumbers, number)) {
    return { declared: true, own: declaredNumbers[number] };
  }
  const own = await ctx.as().db.collection<WhatsAppSecret>("whatsapp_secret").findOne({
    _id: number,
  });
  return { declared: false, own };
}

export default defineAction({
  description: "A delivery from Meta to a number's webhook, signed: what people sent",
  record: false,
  run: async (ctx, input: { number: string; payload: Record<string, unknown> }) => {
    const id = input.number;
    const { declared, own } = await credentials(ctx, id);
    if (!own) return;
    const system = ctx.as();
    const secrets = system.db.collection<WhatsAppSecret>("whatsapp_secret");
    // Signed by the Meta app: what it says is WhatsApp's. A declared number is kept as the app says.
    if (declared) await connected(ctx, id);
    const payload = input.payload;
    const inbound = inboundOf(payload);
    const failed = undeliveredOf(payload);
    if (!inbound.length && !failed.length) return;
    const numbers = system.db.collection<WhatsAppNumber>("whatsapp_number");
    const found = await numbers.find({
      phoneId: { $in: [...new Set([...inbound, ...failed].map((m) => m.phoneId))] },
    });
    // A number of the same Meta app (the secret that signed it), this one first.
    const ours = new Map<string, string>();
    for (const n of found.sort((a, b) => Number(b._id === id) - Number(a._id === id))) {
      if (ours.has(n.phoneId)) continue;
      const theirs = n._id === id ? own : await secrets.findOne({ _id: n._id });
      if (theirs && same(theirs.secret, own.secret)) ours.set(n.phoneId, n._id);
    }
    const kept = inbound.filter((m) => ours.has(m.phoneId));
    const lost = failed.filter((m) => ours.has(m.phoneId));
    if (!kept.length && !lost.length) return;
    // One commit for them all.
    await ctx.transaction((tx) => {
      for (const { phoneId, message, name } of kept) {
        const number = ours.get(phoneId)!;
        tx.emit(
          "whatsapp.received",
          { number, from: message.from, ...(name ? { name } : {}), message },
          { id: `whatsapp:${number}:${message.id}` },
        );
      }
      for (const { phoneId, wamid, to, errors } of lost) {
        const number = ours.get(phoneId)!;
        tx.emit(
          "whatsapp.undelivered",
          { number, wamid, to, ...(errors ? { errors } : {}) },
          { id: `whatsapp:${number}:${wamid}:failed` },
        );
      }
      return Promise.resolve();
    });
  },
});
