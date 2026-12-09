/**
 * `POST /signin/email/sign-up` `{ email, password, name? }`: a code sent. Off without the links
 * (see lib/linked.ts).
 */
import { step } from "../../../../password-sign-in/contract.ts";
import { linked } from "../../../lib/linked.ts";

export default linked(step("email.sign-up", ["email", "password", "name"], { host: true }));
