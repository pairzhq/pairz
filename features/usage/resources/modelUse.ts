/** Every model call's use, rated and kept: usage plugs into the models feature's `modelUse`. */
import type { UseListener } from "../../models/contract.ts";
import { use } from "../lib/use.ts";

const usage: UseListener = { used: use };

export default { usage };
