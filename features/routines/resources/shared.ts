/**
 * A routine says which spaces it runs in, and so who sees it (`in`). Each run is where it ran: a
 * space, or, posting in a chat several spaces see, that chat's place, read with the chat (never by
 * a contact in it). Who changes one, the Actions say.
 */
export default {
  routine: { list: true, seen: "routine.seen" },
  routineRun: { part: "thread", contact: { _id: { $exists: false } } },
};
