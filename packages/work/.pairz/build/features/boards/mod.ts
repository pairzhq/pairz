import { defineFeature } from "pairz";
import feature from "../../../../features/boards/feature.ts";
import actionBoardCreate from "../../../../features/boards/actions/board.create.ts";
import actionBoardDelete from "../../../../features/boards/actions/board.delete.ts";
import actionBoardUpdate from "../../../../features/boards/actions/board.update.ts";
import actionCardCreate from "../../../../features/boards/actions/card.create.ts";
import actionCardDelete from "../../../../features/boards/actions/card.delete.ts";
import actionCardMove from "../../../../features/boards/actions/card.move.ts";
import actionCardUpdate from "../../../../features/boards/actions/card.update.ts";
import collectionBoard from "../../../../features/boards/collections/board.ts";
import collectionCard from "../../../../features/boards/collections/card.ts";
import resourceShared from "../../../../features/boards/resources/shared.ts";
import resourceTools from "../../../../features/boards/resources/tools.ts";
import viewToolCreateBoard from "../../../../features/boards/views/tool/create_board.ts";
import viewToolCreateCard from "../../../../features/boards/views/tool/create_card.ts";
import viewToolListBoards from "../../../../features/boards/views/tool/list_boards.ts";
import viewToolMoveCard from "../../../../features/boards/views/tool/move_card.ts";
import viewToolReadBoard from "../../../../features/boards/views/tool/read_board.ts";
import viewToolUpdateCard from "../../../../features/boards/views/tool/update_card.ts";

export default defineFeature({
  name: "boards",
  ...feature,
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
