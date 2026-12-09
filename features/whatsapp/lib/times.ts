/** How long a WhatsApp chat waits, stays the same, and may be written to freely. */

/**
 * Hours a customer's chat stays the one they're in, quiet: past them, their
 * next message starts a new chat. Twelve: a conversation that goes on later
 * the same day (asking in the morning, paying at lunch) stays one chat, and
 * one the next morning starts afresh, inside the 24 hours Meta lets a
 * business answer freely.
 */
export const GAP = 12;

/**
 * Seconds a customer's chat waits, quiet, before its agent answers: people
 * send two or three short messages a few seconds apart, and each answer
 * costs a turn and a message.
 */
export const QUIET = 4;

/**
 * Hours a number may write to a phone freely after it last wrote: Meta's
 * customer service window. Past them, only a template message reaches it.
 */
export const WINDOW = 24;
