/** Offline transcription (`"fake/<anything>"`): says what it heard, by size. For tests and demos. */
import type { TranscriptionAdapter } from "../../lib/transcribe.ts";

const fake: TranscriptionAdapter = {
  transcribe: ({ audio }) =>
    Promise.resolve({ text: `(A recording, ${audio.data.length} bytes.)` }),
};

export default fake;
