/**
 * Who sees a workflow, and each of its cards: a list each. What's set on a workflow is the same for
 * every space that sees it, so changing it takes who may write in each of them (`whole`); a card is
 * worked on from any space that sees it, and is its own spaces' (`own`), beside those its workflow
 * has see every card.
 */
export default {
  workflow: { list: true, whole: true, seen: "workflow.seen" },
  card: { list: true, own: "own", seen: "card.seen" },
};
