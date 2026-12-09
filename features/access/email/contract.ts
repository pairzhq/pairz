/**
 * The email sign-in features' contract: what other features may import: the
 * shape of their settings. They reach the rest by name: `email.invite`,
 * `email.import`, `password.set`, `password.import`. The email port's
 * shapes (a message, an adapter, its settings) are the email feature's, in
 * features/email/.
 */
export type {
  EmailAdapter,
  EmailAttachment,
  EmailMessage,
  EmailSettings,
  SendmailSettings,
  SmtpSettings,
} from "../../email/contract.ts";

/**
 * One message the sign-in sends, as words with blanks: `{app}`, `{email}`,
 * and per message `{code}` and `{minutes}` (a code), or `{link}` and
 * `{hours}` (an invitation). In `html`, what fills a blank is escaped.
 */
export type EmailWords = { subject: string; text: string; html?: string };

/** The messages email sign-in sends, by what they're for. */
export type EmailSignInMessages = {
  verify: EmailWords;
  reset: EmailWords;
  invite: EmailWords;
  exists: EmailWords;
  /** A code to sign in with (`signInByCode`); English unless the app says. */
  signin?: EmailWords;
};

/**
 * What email sign-in says on one host (a brand the app serves there): its
 * name, who its messages are from (one the `email` resource allows), its
 * messages' words, and where its links go (`https://<host>` unless said).
 */
export type EmailSignInHost = {
  app?: string;
  from?: string;
  messages?: { [K in keyof EmailSignInMessages]?: Partial<EmailWords> };
  origin?: string;
};

/** The `emailSignIn` resource: what email sign-in says, and whether people make accounts. */
export type EmailSignInSettings = {
  /**
   * Whether people make an account themselves (`POST /signin/email/sign-up`);
   * else only an invitation makes one (`email.invite`). Yes unless said.
   */
  signUp?: boolean;
  /**
   * Whether people may sign in with a code sent to their address, with no
   * password (`email.code`, then `email.enter`); with `signUp`, that makes
   * an account too. No unless said.
   */
  signInByCode?: boolean;
  /** What messages call the app (`{app}`): the host of the `links` origin unless said. */
  app?: string;
  /**
   * The messages, by what they're for: a sign-up's code (`verify`), a new
   * password's (`reset`), an invitation's link (`invite`), a sign-up for an
   * address that has an account already (`exists`), and a code to sign in
   * with (`signin`). English unless the app says; a later feature patches one
   * word of one.
   */
  messages?: EmailSignInMessages;
  /**
   * Per host the page is served on (a brand's: `"brand.example"`), what
   * changes there: its name, sender, words and links. The route says the
   * host; a host not here says what the rest does.
   */
  hosts?: Record<string, EmailSignInHost>;
  /**
   * How much one address, and one caller, may ask (`too_many` past it):
   * messages to an address an hour (`sends`, 5); tries at a password, a code
   * or a link for an address in 15 minutes (`tries`, 10); and everything one
   * caller (by network address) asks in 15 minutes (`address`, 30).
   */
  limits?: { sends?: number; tries?: number; address?: number };
};

/** What a sign-in that ends signed in answers (the route sets the session in its cookie). */
export type SignedInByEmail = { person: string; session: string; new?: boolean };

/**
 * The `passwordSignIn` resource: how people sign in by an identifier (a
 * username, a badge number, a CPF) and a password.
 */
export type PasswordSignInSettings = {
  /**
   * Characters an identifier is read without, wherever it's typed or set:
   * `".-/"` for a CPF typed with its dots. Spaces never count, nor case.
   */
  ignore?: string;
  /**
   * How much one identifier, and one caller, may try (`too_many` past it):
   * tries at an identifier's password in 15 minutes (`tries`, 10), and all
   * one caller asks in 15 minutes (`address`, 30).
   */
  limits?: { tries?: number; address?: number };
};
