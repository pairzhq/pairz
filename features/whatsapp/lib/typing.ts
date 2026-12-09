/** "Typing…" kept up while an agent works (actions/whatsapp.typing.ts): how often, and by which timer. */

/** How often "typing…" is shown again (ms): WhatsApp hides it after 25 seconds. */
export const AGAIN = 20_000;

/** A chat's timer: one per chat, set again by each message they send. */
export const typingTimer = (thread: string) => `whatsapp.typing:${thread}`;
