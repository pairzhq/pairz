/**
 * Each says who sees it (`in`), and is changed where they write; its versions and who has it open
 * are parts of it, where it is, and who's in it, whoever reads it says.
 */
export default {
  document: { list: true, seen: "document.seen" },
  documentVersion: { part: "document" },
  documentPresence: { part: "document", write: "read" },
};
