/** What Google sign-in's routes share: their JSON answers, and whether it's on. */
import type { Route } from "../../../runtime/mod.ts";
import { settingsOf } from "./settings.ts";

export const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

/** Whether it's on: the app gives a client id (else its routes answer 404). */
export const on = (runtime: Parameters<Route>[1]["runtime"]) =>
  !![settingsOf({ resources: runtime.describe().resources }).clientId].flat()[0];
