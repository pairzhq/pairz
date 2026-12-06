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
import viewToolCreateBoard from "../../../../plugins/boards/views/tool/create_board.ts";
import viewToolCreateCard from "../../../../plugins/boards/views/tool/create_card.ts";
import viewToolListBoards from "../../../../plugins/boards/views/tool/list_boards.ts";
import viewToolMoveCard from "../../../../plugins/boards/views/tool/move_card.ts";
import viewToolReadBoard from "../../../../plugins/boards/views/tool/read_board.ts";
import viewToolUpdateCard from "../../../../plugins/boards/views/tool/update_card.ts";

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
  views: {
    "tool:create_board": viewToolCreateBoard,
    "tool:create_card": viewToolCreateCard,
    "tool:list_boards": viewToolListBoards,
    "tool:move_card": viewToolMoveCard,
    "tool:read_board": viewToolReadBoard,
    "tool:update_card": viewToolUpdateCard,
  },
});
