/** What's being said in a call: the `voice_call` View's (views/voice_call.ts), read by the socket. */

/** An agent's words in the call: its message, its turn, and what it was. */
export type Said = {
  _id: string;
  turn?: string;
  replyTo?: string;
  failed?: boolean;
  stopped?: boolean;
  text: string;
  at: string;
};

export type Saying = {
  said: Said[];
  /** The turn writing now, and its words so far when they may be said (else none). */
  live?: { turn: string; text: string; tools?: true };
  end?: { reason: string; after?: string };
};

/** The latest of what's been said that it shows: the socket keeps what it said already. */
