/**
 * `POST /signin/email/forgot` `{ email }`: a code sent, if it's someone's. Off without the links
 * (see lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.forgot", ["email"], { host: true }));
