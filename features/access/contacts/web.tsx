/**
 * Contacts on the web: their names, wherever a page shows who wrote
 * (spaces' `names` resource, for the browser): "Ana", not "someone".
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { CONTACT } from "./contract.ts";

export const contactsWeb: Feature = defineFeature({
  name: "contacts-web",
  resources: { names: { contact: { collection: "contact", prefix: CONTACT } } },
});

export default contactsWeb;
