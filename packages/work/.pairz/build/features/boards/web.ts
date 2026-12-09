import { defineFeature } from "pairz";
import feature from "../../../../features/boards/feature.web.ts";
import resourcePalette from "../../../../features/boards/resources/web/palette.ts";
import resourceSpaceTabs from "../../../../features/boards/resources/web/spaceTabs.ts";
import resourceToolViews from "../../../../features/boards/resources/web/toolViews.ts";
import viewBoardInline from "../../../../features/boards/views/web/board.inline.tsx";
import viewBoardStep from "../../../../features/boards/views/web/board.step.tsx";
import viewBoard from "../../../../features/boards/views/web/board.tsx";
import viewBoardsPalette from "../../../../features/boards/views/web/boards.palette.tsx";
import viewBoardsTab from "../../../../features/boards/views/web/boards.tab.tsx";

export default defineFeature({
  name: "boards-web",
  ...feature,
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
