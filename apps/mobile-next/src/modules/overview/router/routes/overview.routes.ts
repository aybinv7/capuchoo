import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const overviewRoutes: Router.RouteParameters[] = [
  {
    name: "overview",
    path: "/overview/",
    async: lazyRoute(() => import("@/modules/overview/views/OverviewView.vue")),
  },
];

export default overviewRoutes;
