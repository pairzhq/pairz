/** `transcription.transcribe`: speech to text from outside, with the audio as base64. */
import { defineAction } from "../../../runtime/mod.ts";
import type { ModelRef } from "../lib/choice.ts";
import type { ModelInput } from "../lib/request.ts";
import { transcribe as transcribeAudio } from "../lib/transcribe.ts";

/** Base64 to bytes, with web standards only. */
const decodeBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export default defineAction({
  run: (ctx, { model, audio, tags, ...rest }: {
    model: ModelInput;
    /** The audio, base64-encoded. */
    audio: string;
    type: string;
    filename?: string;
    language?: string;
    prompt?: string;
    // What it's for (thread, purpose…): its usage record's tags.
    tags?: Record<string, string>;
  }) =>
    transcribeAudio(ctx, {
      model: model as ModelRef,
      audio: { ...rest, data: decodeBase64(audio) },
      ...(tags ? { tags: tags as Record<string, string> } : {}),
    }),
});
