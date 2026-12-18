import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const accountsRoutes: Router.RouteParameters[] = [
  {
    name: "accounts",
    path: "/accounts/",
    async: lazyRoute(() => import("@/modules/accounts/views/AccountsView.vue")),
  },
  {
    name: "accounts-sign-in",
    path: "/accounts/sign-in/",
    async: lazyRoute(() => import("@/modules/accounts/views/SignInView.vue")),
  },
];

export default accountsRoutes;
