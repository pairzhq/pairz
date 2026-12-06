import { definePlugin } from "pairz";
import plugin from "../../../../plugins/boards/plugin.web.ts";
import resourcePalette from "../../../../plugins/boards/resources/web/palette.ts";
import resourceSpaceTabs from "../../../../plugins/boards/resources/web/spaceTabs.ts";
import resourceToolViews from "../../../../plugins/boards/resources/web/toolViews.ts";
import viewBoardInline from "../../../../plugins/boards/views/web/board.inline.tsx";
import viewBoardStep from "../../../../plugins/boards/views/web/board.step.tsx";
import viewBoard from "../../../../plugins/boards/views/web/board.tsx";
import viewBoardsPalette from "../../../../plugins/boards/views/web/boards.palette.tsx";
import viewBoardsTab from "../../../../plugins/boards/views/web/boards.tab.tsx";

export default definePlugin({
  name: "boards-web",
  ...plugin,
  resources: {
    "palette": resourcePalette,
    "spaceTabs": resourceSpaceTabs,
    "toolViews": resourceToolViews,
  },
  views: {
    "board.inline": viewBoardInline,
    "board.step": viewBoardStep,
    "board": viewBoard,
    "boards.palette": viewBoardsPalette,
    "boards.tab": viewBoardsTab,
  },
});
