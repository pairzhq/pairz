import { defineFeature } from "pairz";
import feature from "../../../../features/documents/feature.ts";
import actionDocumentCreate from "../../../../features/documents/actions/document.create.ts";
import actionDocumentDelete from "../../../../features/documents/actions/document.delete.ts";
import actionDocumentPresence from "../../../../features/documents/actions/document.presence.ts";
import actionDocumentRename from "../../../../features/documents/actions/document.rename.ts";
import actionDocumentRestore from "../../../../features/documents/actions/document.restore.ts";
import actionDocumentSave from "../../../../features/documents/actions/document.save.ts";
import collectionDocument from "../../../../features/documents/collections/document.ts";
import collectionDocumentPresence from "../../../../features/documents/collections/documentPresence.ts";
import collectionDocumentVersion from "../../../../features/documents/collections/documentVersion.ts";
import resourceShared from "../../../../features/documents/resources/shared.ts";
import resourceTools from "../../../../features/documents/resources/tools.ts";
import viewToolAppendDocument from "../../../../features/documents/views/tool/append_document.ts";
import viewToolEditDocument from "../../../../features/documents/views/tool/edit_document.ts";
import viewToolListDocuments from "../../../../features/documents/views/tool/list_documents.ts";
import viewToolReadDocument from "../../../../features/documents/views/tool/read_document.ts";
import viewToolWriteDocument from "../../../../features/documents/views/tool/write_document.ts";
import type { JSONSchema, QueryDef } from "pairz";

// A named query, as a function or { run, allow }, with its params' schema.
const withInput = (query: QueryDef | undefined, input: JSONSchema): QueryDef =>
  typeof query === "function" ? { run: query, input } : { ...query!, input };

export default defineFeature({
  name: "documents",
  ...feature,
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
