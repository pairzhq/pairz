/**
 * `email.invitation` `{ token }`: which address a link is for, while it
 * works: the page shows it as the person chooses their password.
 *
 * The token travels in the link's fragment, which browsers never send to a
 * server, and is kept only as its seal (see lib/codes.ts). The route
 * passes who calls (`address`) for the limits. Unrecorded: inputs hold
 * tokens and passwords, answers sessions.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { byEmail } from "../lib/limits.ts";
import { aTry } from "../../password-sign-in/contract.ts";
import { invitationOf } from "../lib/invitations.ts";

export default defineAction({
  description: "Which address an invitation's link is for, while it works",
  record: false,
  run: async (ctx, input: {
    /**
     * @minLength 20
     * @maxLength 200
     */
    token: string;
    // The caller, as the route counted them (an address, or `unknown`): for the limits.
    /**
     * @minLength 1
     * @maxLength 80
     */
    address?: string;
  }) => {
    await aTry(ctx, { address: input.address }, byEmail(ctx));
    return { email: (await invitationOf(ctx, input.token)).email };
  },
});
