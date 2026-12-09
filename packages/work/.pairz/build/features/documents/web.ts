import { defineFeature } from "pairz";
import feature from "../../../../features/documents/feature.web.ts";
import resourcePalette from "../../../../features/documents/resources/web/palette.ts";
import resourceSpaceTabs from "../../../../features/documents/resources/web/spaceTabs.ts";
import resourceToolViews from "../../../../features/documents/resources/web/toolViews.ts";
import viewDocumentHistory from "../../../../features/documents/views/web/document.history.tsx";
import viewDocumentPalette from "../../../../features/documents/views/web/document.palette.tsx";
import viewDocumentRead from "../../../../features/documents/views/web/document.read.tsx";
import viewDocumentStep from "../../../../features/documents/views/web/document.step.tsx";
import viewDocument from "../../../../features/documents/views/web/document.tsx";
import viewDocumentVersion from "../../../../features/documents/views/web/document.version.tsx";
import viewDocuments from "../../../../features/documents/views/web/documents.tsx";

export default defineFeature({
  name: "documents-web",
  ...feature,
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
