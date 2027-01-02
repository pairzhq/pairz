import { usesOnWorkflow } from "../lib/uses.ts";

// The prices that name a workflow's columns or fields (workflows' `workflowUses`): whoever takes
// one off is told which plugin charges by it.
export default { prices: { find: usesOnWorkflow } };
