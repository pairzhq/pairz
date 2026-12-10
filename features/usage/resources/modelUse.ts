/** The ledger hears every model call (it plugs into the models feature's `modelUse`) and records it rated. */
import type { UseListener } from "../../models/contract.ts";
import { recordUse } from "../lib/use.ts";

const ledger: UseListener = { used: recordUse };

export default { ledger };
