import { definePlugin } from "pairz";
import plugin from "../../../../plugins/boards/plugin.ts";
import actionBoardCreate from "../../../../plugins/boards/actions/board.create.ts";
import actionBoardDelete from "../../../../plugins/boards/actions/board.delete.ts";
import actionBoardUpdate from "../../../../plugins/boards/actions/board.update.ts";
import actionCardCreate from "../../../../plugins/boards/actions/card.create.ts";
import actionCardDelete from "../../../../plugins/boards/actions/card.delete.ts";
import actionCardMove from "../../../../plugins/boards/actions/card.move.ts";
import actionCardUpdate from "../../../../plugins/boards/actions/card.update.ts";
import collectionBoard from "../../../../plugins/boards/collections/board.ts";
import collectionCard from "../../../../plugins/boards/collections/card.ts";
import resourceShared from "../../../../plugins/boards/resources/shared.ts";
import resourceTools from "../../../../plugins/boards/resources/tools.ts";

export default definePlugin({
  name: "boards",
  ...plugin,
  actions: {
    "board.create": actionBoardCreate,
    "board.delete": actionBoardDelete,
    "board.update": actionBoardUpdate,
    "card.create": actionCardCreate,
    "card.delete": actionCardDelete,
    "card.move": actionCardMove,
    "card.update": actionCardUpdate,
  },
  collections: {
    "board": collectionBoard,
    "card": collectionCard,
  },
  resources: {
    "shared": resourceShared,
    "tools": resourceTools,
  },
});
