/** The org's policy for its spaces' servers: one document, `org` (see lib/policy.ts). */
import { defineCollection } from "../../../runtime/mod.ts";
import type { McpSpacesPolicy } from "../contract.ts";

interface PolicyFields {
  spaces: McpSpacesPolicy;
}

export default defineCollection<PolicyFields>({ events: false });
