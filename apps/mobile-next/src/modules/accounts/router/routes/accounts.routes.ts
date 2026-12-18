import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const accountsRoutes: Router.RouteParameters[] = [
  {
    name: "accounts",
    path: "/accounts/",
    async: lazyRoute(() => import("@/modules/accounts/views/AccountsView.vue")),
  },
];

export default accountsRoutes;
