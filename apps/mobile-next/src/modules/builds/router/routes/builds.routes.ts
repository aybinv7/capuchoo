import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const buildsRoutes: Router.RouteParameters[] = [
  {
    name: "builds",
    path: "/builds/",
    async: lazyRoute(() => import("@/modules/builds/views/BuildsView.vue")),
  },
];

export default buildsRoutes;
