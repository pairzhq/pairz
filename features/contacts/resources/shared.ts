// A contact's record lives in its line's space; only trusted code changes it. A contact is a
// member (of its chats, and of its own record): reading it labels nothing, as for an agent.
export default { contact: { write: "manage", member: "contact" } };
