/**
 * `email.invite` `{ email, name?, person?, host? }`: the person this
 * address is (who it already was; else someone new, by the id given or one
 * made), answered at once so the caller can hand them what they bought.
 * When they have no password yet, a link goes to the address (the `invite`
 * message: `<links origin>/#email-invite=<token>`; for a `host` the
 * `emailSignIn` resource names, its words, sender and origin), working
 * once, for a day; links sent before still work until one is used.
 * Trusted code's: no actor calls it.
 *
 * The token travels in the link's fragment, which browsers never send to a
 * server, and is kept only as its seal (see lib/codes.ts). The route
 * passes who calls (`address`) for the limits. Unrecorded: inputs hold
 * tokens and passwords, answers sessions.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Code } from "../collections/email_code.ts";
import type { Login } from "../collections/email_login.ts";
import { LINK_HOURS, newToken, seal, tokenText } from "../lib/codes.ts";
import { emailIn } from "../lib/inputs.ts";
import { mail, originFor } from "../lib/mail.ts";
import { personFor } from "../lib/people.ts";
import { keepPerson } from "../../password-sign-in/contract.ts";
import { linksFor } from "../lib/settings.ts";
import { INVITE_FRAGMENT } from "../lib/invitations.ts";

export default defineAction({
  description: "The person for an address, sent a link to choose a password when they have none",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 254
     */
    email: string;
    /** @maxLength 120 */
    name?: string;
    // The id a new person gets (else one is made).
    /**
     * @minLength 1
     * @maxLength 200
     */
    person?: string;
    // The host whose words, sender and origin the message has (`emailSignIn.hosts`).
    /** @maxLength 253 */
    host?: string;
  }) => {
    const email = emailIn(input.email);
    const logins = ctx.as().db.collection<Login>("email_login");
    let login = await logins.findOne({ _id: email });
    if (login?.hash && login.verified) return { person: login.person, new: false, sent: false };
    let { person, new: made } = await personFor(ctx, email, login, input.person);
    if (!login) {
      try {
        await logins.insertOne({
          _id: email,
          person,
          verified: false,
          at: new Date().toISOString(),
        });
      } catch (error) {
        // Invited at once by another call: theirs stands.
        if ((error as { code?: string }).code !== "duplicate_key") throw error;
        login = await logins.findOne({ _id: email });
        person = login!.person;
        made = false;
      }
    }
    await keepPerson(ctx, person, { email, name: input.name });
    const links = linksFor(ctx);
    const token = newToken();
    const now = Date.now();
    const expires = new Date(now + LINK_HOURS * 3_600_000).toISOString();
    await ctx.as().db.collection<Code>("email_code").insertOne({
      _id: await seal(links, tokenText(token)),
      email,
      purpose: "invite",
      tries: 0,
      expires,
      until: expires,
      at: new Date(now).toISOString(),
    });
    const link = `${originFor(ctx, input.host)}/#${INVITE_FRAGMENT}=${token}`;
    await mail(ctx, "invite", email, { link }, input.host);
    return { person, new: made, sent: true };
  },
});
