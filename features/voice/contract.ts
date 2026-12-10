/**
 * The voice feature's contract: what other features and apps may import: the
 * shape of a number the app declares and of the feature's settings (the
 * `voice` resource), its defaults (`VOICE_LIMITS`, `VOICE_GAP`,
 * `VOICE_TEXTS`), a call's record, and Twilio's signature
 * (`twilioSignature`, for a test's fake Twilio). They reach the rest by
 * name: its collections (`voice_call`, `voice_phone`, `voice_blocked`), its
 * Views (`voice.message` and `voice_call`), its tool
 * (`end_call`) and its Actions for managers (`voice.block`, `voice.unblock`).
 */
export type { VoiceCall } from "./collections/voice_call.ts";
export type { VoiceBlock } from "./collections/voice_blocked.ts";
export {
  type DeclaredVoiceNumber,
  GAP as VOICE_GAP,
  KEEP as VOICE_KEEP,
  LIMITS as VOICE_LIMITS,
  type Limits as VoiceLimits,
  TEXTS as VOICE_TEXTS,
  type Texts as VoiceTexts,
  type VoiceNumber,
  type VoiceSettings,
} from "./lib/settings.ts";
export { sign as twilioSignature } from "./lib/signature.ts";
