/**
 * `POST /signin/email/invitation` `{ token }`: the address a link is for. Off without the links
 * (see lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.invitation", ["token"]));
