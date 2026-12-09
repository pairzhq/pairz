/**
 * Push notifications' web front end, for the browser: Notifications
 * (`/notifications`), in the person's menu, where they turn them on for this
 * device and off for any of theirs. Add it beside the web shell:
 *
 * ```ts
 * await web({ features: [webShell, chatWeb, pushWeb], root });
 * ```
 */
import { defineFeature, type Feature } from "../../../runtime/mod.ts";
import { notificationsView } from "./views/web/notifications.tsx";

export const pushWeb: Feature = defineFeature({
  name: "push-web",
  requires: ["push", "web-shell"],
  views: { notifications: notificationsView },
  resources: {
    userMenu: {
      notifications: { label: "Notifications", icon: "bell", href: "/notifications", order: 20 },
    },
  },
});

export default pushWeb;
