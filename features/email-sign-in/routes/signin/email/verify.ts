/**
 * `POST /signin/email/verify` `{ email, code }`: signed in. Off without the links (see
 * lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.verify", ["email", "code"], { signs: true }));
