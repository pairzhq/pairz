/**
 * Each says who sees it (`in`), and is changed where they write; its versions and who has it open
 * are parts of it, where it is, and who's in it, whoever reads it says. What it said before is for
 * those inside: a contact it's shared with reads it as it is.
 */
export default {
  document: { list: true, seen: "document.seen" },
  documentVersion: { part: "document", contact: { _id: { $in: [] } } },
  documentPresence: { part: "document", write: "read" },
};
