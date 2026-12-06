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
import viewToolAppendDocument from "../../../../plugins/documents/views/tool/append_document.ts";
import viewToolEditDocument from "../../../../plugins/documents/views/tool/edit_document.ts";
import viewToolListDocuments from "../../../../plugins/documents/views/tool/list_documents.ts";
import viewToolReadDocument from "../../../../plugins/documents/views/tool/read_document.ts";
import viewToolWriteDocument from "../../../../plugins/documents/views/tool/write_document.ts";
import type { JSONSchema, QueryDef } from "pairz";

// A named query, as a function or { run, allow }, with its params' schema.
const withInput = (query: QueryDef | undefined, input: JSONSchema): QueryDef =>
  typeof query === "function" ? { run: query, input } : { ...query!, input };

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
    "document": {
      ...collectionDocument,
      queries: {
        ...collectionDocument.queries,
        "list": withInput(collectionDocument.queries?.["list"], {
          "type": "object",
          "properties": {
            "in": {
              "type": "string"
            }
          },
          "required": [
            "in"
          ],
          "additionalProperties": false
        }),
        "recent": withInput(collectionDocument.queries?.["recent"], {
          "type": "object",
          "properties": {
            "limit": {
              "type": "number"
            }
          },
          "additionalProperties": false
        }),
      },
    },
    "documentPresence": collectionDocumentPresence,
    "documentVersion": {
      ...collectionDocumentVersion,
      queries: {
        ...collectionDocumentVersion.queries,
        "history": withInput(collectionDocumentVersion.queries?.["history"], {
          "type": "object",
          "properties": {
            "document": {
              "type": "string"
            },
            "limit": {
              "type": "number"
            }
          },
          "required": [
            "document"
          ],
          "additionalProperties": false
        }),
      },
    },
  },
  resources: {
    "shared": resourceShared,
    "tools": resourceTools,
  },
  views: {
    "tool:append_document": viewToolAppendDocument,
    "tool:edit_document": viewToolEditDocument,
    "tool:list_documents": viewToolListDocuments,
    "tool:read_document": viewToolReadDocument,
    "tool:write_document": viewToolWriteDocument,
  },
});
