/**
 * The WhatsApp feature's contract: what other features and apps may import:
 * the shapes of a connected number, a linked phone and a WhatsApp
 * conversation, and of the feature's settings (the `whatsapp` resource); and
 * WhatsApp's toolkit, for `whatsapp.*` Views: the parts a View returns,
 * each one WhatsApp message, built and checked against Meta's limits
 * (`text`, `buttons`, `list`, `carousel`, `image`, `document`; `clip` cuts a
 * title on purpose).
 *
 * ```ts
 * views: {
 *   "addition:booking": {
 *     whatsapp: ({ thread }, ctx) => ({
 *       key: `trips:${search}`,
 *       parts: [carousel("Some trips for 12/11", cards)],
 *       fallback: [text(numbered)],
 *       note: "6 trips as a carousel",
 *     }),
 *   },
 * }
 * ```
 *
 * A tap comes back as the message's `tap` (`{ id, title, key }`): what was
 * chosen, never what may be done. Agents read its id as it came, so a tool
 * acting on one (choosing a trip) checks it against what was shown there.
 *
 * The template messages the app declares (the `whatsappTemplates`
 * resource) are `WhatsAppTemplate`s; a template to send, by the app's name
 * for it, is a `TemplateSend` (`whatsapp.template`'s input, and a number's
 * `fallback`). `WINDOW` is Meta's 24 hours.
 *
 * They reach the rest by name: its collections (`whatsapp_number`,
 * `whatsapp_phone`, `whatsapp_thread`), its event (`whatsapp.received`) and
 * its Actions (`whatsapp.connect`, `whatsapp.credentials`,
 * `whatsapp.disconnect`, `whatsapp.webhook`, `whatsapp.link`,
 * `whatsapp.unlink`, `whatsapp.move`, `whatsapp.set`, `whatsapp.block`,
 * `whatsapp.template`).
 */
export type { WhatsAppNumber } from "./collections/whatsapp_number.ts";
export type { WhatsAppPhone } from "./collections/whatsapp_phone.ts";
export { GAP, WINDOW } from "./lib/times.ts";
export type { WhatsAppCode } from "./collections/whatsapp_code.ts";
export type { WhatsAppThread } from "./collections/whatsapp_thread.ts";
export type {
  DeclaredNumber,
  TemplateSend,
  WhatsAppSettings,
  WhatsAppTemplate,
  WhatsAppTemplatesSettings,
} from "./lib/settings.ts";
export {
  buttons,
  type Card,
  carousel,
  type Choice,
  clip,
  document,
  image,
  list,
  type Row,
  type Section,
  text,
  type WaMedia,
  type WaPart,
} from "./lib/parts.ts";
export { hookRoute } from "./lib/hook.ts";
