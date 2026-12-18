import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const sessionsRoutes: Router.RouteParameters[] = [
  {
    name: "sessions",
    path: "/sessions/",
    async: lazyRoute(() => import("@/modules/sessions/views/SessionsView.vue")),
  },
];

export default sessionsRoutes;
