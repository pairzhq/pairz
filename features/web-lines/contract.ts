/**
 * The web lines' contract: the shapes of the web sites' settings
 * (`resources.web`: `WebSettings`, each a `DeclaredSite`), their limits'
 * (`WebLimits`) and the limits a site has unless it says (`WEB_LIMITS`). Other
 * features and apps reach the rest by name: its Actions (`contact.arrive`,
 * `contact.sending`, `contact.spent`, `contact.budget`, `contact.prune`) and
 * collections (`contact_visitor`, `contact_rate`).
 */
export {
  type DeclaredSite,
  LIMITS as WEB_LIMITS,
  type WebLimits,
  type WebSettings,
} from "./lib/lines.ts";
