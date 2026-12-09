import type { EmailSignInSettings } from "../contract.ts";
import { MESSAGES } from "../lib/messages.ts";

// The `emailSignIn` resource: its messages in English, which a later feature patches word by word.
export default { messages: MESSAGES } satisfies EmailSignInSettings;
