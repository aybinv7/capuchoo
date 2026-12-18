import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const inboxRoutes: Router.RouteParameters[] = [
  {
    name: "inbox",
    path: "/inbox/",
    async: lazyRoute(() => import("@/modules/inbox/views/InboxView.vue")),
  },
  {
    name: "inbox-preferences",
    path: "/inbox/preferences/",
    async: lazyRoute(() => import("@/modules/inbox/views/NotificationPreferencesView.vue")),
  },
];

export default inboxRoutes;
