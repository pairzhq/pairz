/**
 * Files as chat checks them: what their content and media type look like,
 * how much of one a message, an agent or a draft takes, and whose a draft is.
 * Each constraint a schema says too has its type beside it (`MediaType`,
 * `Base64`): `pairz gen` makes the schema from the type, so keep both alike.
 */

/**
 * Base64 as `data` holds it: the alphabet and its padding, nothing else (no
 * line breaks, no `data:` prefix), so any four characters from the start of
 * a group decode on their own, and a file is served in parts.
 */
export const BASE64 = "^[A-Za-z0-9+/]*={0,2}$";

/** @pattern ^[A-Za-z0-9+/]*={0,2}$ */
export type Base64 = string;

/** The longest media type a file may say it is (RFC 6838's longest type or subtype name). */
export const MEDIA_TYPE_LENGTH = 127;

/**
 * What a file's media type looks like: `type/subtype`, then parameters
 * (`audio/ogg; codecs=opus`, as WhatsApp sends voice notes), on one line:
 * an agent is told it (`[file a.bin: <type>, …, id …]`).
 */
export const MEDIA_TYPE =
  /^[A-Za-z0-9][\w!#$&^.+-]*\/[A-Za-z0-9][\w!#$&^.+-]*(?: *; *[\w!#$&^.+-]+=(?:[\w!#$&^.+-]+|"[ !#-\[\]-~]*"))* *$/;

/**
 * @maxLength 127
 * @pattern ^[A-Za-z0-9][\w!#$&^.+-]*\/[A-Za-z0-9][\w!#$&^.+-]*(?: *; *[\w!#$&^.+-]+=(?:[\w!#$&^.+-]+|"[ !#-\[\]-~]*"))* *$
 */
export type MediaType = string;

/**
 * @minimum 0
 * @maximum 1
 */
type Loudness = number;

// A recording's length (ms) and its loudness over time, for its player, as a file is given.
export type VoiceGiven = {
  /** @minimum 0 */
  duration: number;
  /** @maxItems 64 */
  peaks?: Loudness[];
};

/** Media types read as text: what agents get the content of. */
/** How much of a text file an agent is sent. */
export const FILE_CHARS = 20_000;

export const textual = (type: string): boolean =>
  type.startsWith("text/") || /json|xml|yaml|csv|javascript|typescript/.test(type);

/** How large a file sent as base64 is, in bytes. */
export const sizeOf = (data: string) => Math.floor(data.replace(/=+$/, "").length * 3 / 4);

/** The most a file's content may be, as base64 (about 10 MB): people's and agents' alike. */
export const FILE_DATA = 14_000_000;

/** The most files a message carries. */
export const MOST_FILES = 10;

/**
 * Who writes as themselves (`chat.send`, `chat.attach`): people (and their
 * keys) and contacts, whose messages and files are their own. Never an
 * agent, whomever it works for: its words are its turn's, never its
 * person's.
 */
export const themselves = (actor: { kind: string }): boolean =>
  actor.kind === "person" || actor.kind === "contact";

/**
 * Whose drafts are whose: a person by id, a contact as `contact:<id>`
 * (as messages name their sender), the system as `system`; anyone else
 * (an agent) has none.
 */
export const drafter = (actor?: { kind: string; id: string }): string | undefined =>
  !actor || actor.kind === "system"
    ? "system"
    : actor.kind === "person"
    ? actor.id
    : actor.kind === "contact"
    ? `contact:${actor.id}`
    : undefined;

/** A base64 file's content as text. */
export const text = (data: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
