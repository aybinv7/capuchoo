import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const downloadsRoutes: Router.RouteParameters[] = [
  {
    name: "downloads",
    path: "/downloads/",
    async: lazyRoute(() => import("@/modules/downloads/views/DownloadsView.vue")),
  },
];

export default downloadsRoutes;
