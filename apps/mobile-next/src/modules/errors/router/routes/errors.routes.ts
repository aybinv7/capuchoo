import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const errorsRoutes: Router.RouteParameters[] = [
  {
    name: "errors",
    path: "/errors/",
    async: lazyRoute(() => import("@/modules/errors/views/ErrorsView.vue")),
  },
];

export default errorsRoutes;
