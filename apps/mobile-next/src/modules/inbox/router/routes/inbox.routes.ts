import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const inboxRoutes: Router.RouteParameters[] = [
  {
    name: "inbox",
    path: "/inbox/",
    async: lazyRoute(() => import("@/modules/inbox/views/InboxView.vue")),
  },
];

export default inboxRoutes;
