import { definePlugin } from "pairz";
import plugin from "../../../../plugins/documents/plugin.web.ts";
import resourcePalette from "../../../../plugins/documents/resources/web/palette.ts";
import resourceSpaceTabs from "../../../../plugins/documents/resources/web/spaceTabs.ts";
import resourceToolViews from "../../../../plugins/documents/resources/web/toolViews.ts";
import viewDocumentHistory from "../../../../plugins/documents/views/web/document.history.tsx";
import viewDocumentPalette from "../../../../plugins/documents/views/web/document.palette.tsx";
import viewDocumentRead from "../../../../plugins/documents/views/web/document.read.tsx";
import viewDocumentStep from "../../../../plugins/documents/views/web/document.step.tsx";
import viewDocument from "../../../../plugins/documents/views/web/document.tsx";
import viewDocumentVersion from "../../../../plugins/documents/views/web/document.version.tsx";
import viewDocuments from "../../../../plugins/documents/views/web/documents.tsx";

export default definePlugin({
  name: "documents-web",
  ...plugin,
  resources: {
    "palette": resourcePalette,
    "spaceTabs": resourceSpaceTabs,
    "toolViews": resourceToolViews,
  },
  views: {
    "document.history": viewDocumentHistory,
    "document.palette": viewDocumentPalette,
    "document.read": viewDocumentRead,
    "document.step": viewDocumentStep,
    "document": viewDocument,
    "document.version": viewDocumentVersion,
    "documents": viewDocuments,
  },
});
