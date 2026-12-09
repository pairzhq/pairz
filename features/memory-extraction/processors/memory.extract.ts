// Each shared message waits for the next extraction: every few, or once its conversation is quiet.
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Message } from "../../agents/chat/contract.ts";
import { noted } from "../lib/extract.ts";

export default defineProcessor({
  on: "message.created",
  where: { "doc.private": { $ne: true } },
  key: (event) => String((event.data.doc as Message).thread),
  run: (ctx, event) => noted(ctx, event.data.doc as Message),
});
