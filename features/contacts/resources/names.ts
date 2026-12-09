import { CONTACT } from "../contract.ts";

// Contacts by name among the people an agent is told of: a `names` source for `contact:` ids.
export default { contact: { collection: "contact", prefix: CONTACT } };
