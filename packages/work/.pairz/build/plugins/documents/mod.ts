import { definePlugin } from "pairz";
import plugin from "../../../../plugins/documents/plugin.ts";
import actionDocumentCreate from "../../../../plugins/documents/actions/document.create.ts";
import actionDocumentDelete from "../../../../plugins/documents/actions/document.delete.ts";
import actionDocumentPresence from "../../../../plugins/documents/actions/document.presence.ts";
import actionDocumentRename from "../../../../plugins/documents/actions/document.rename.ts";
import actionDocumentRestore from "../../../../plugins/documents/actions/document.restore.ts";
import actionDocumentSave from "../../../../plugins/documents/actions/document.save.ts";
import collectionDocument from "../../../../plugins/documents/collections/document.ts";
import collectionDocumentPresence from "../../../../plugins/documents/collections/documentPresence.ts";
import collectionDocumentVersion from "../../../../plugins/documents/collections/documentVersion.ts";
import resourceShared from "../../../../plugins/documents/resources/shared.ts";
import resourceTools from "../../../../plugins/documents/resources/tools.ts";

export default definePlugin({
  name: "documents",
  ...plugin,
  actions: {
    "document.create": actionDocumentCreate,
    "document.delete": actionDocumentDelete,
    "document.presence": actionDocumentPresence,
    "document.rename": actionDocumentRename,
    "document.restore": actionDocumentRestore,
    "document.save": actionDocumentSave,
  },
  collections: {
    "document": collectionDocument,
    "documentPresence": collectionDocumentPresence,
    "documentVersion": collectionDocumentVersion,
  },
  resources: {
    "shared": resourceShared,
    "tools": resourceTools,
  },
});
