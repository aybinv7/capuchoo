import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

/** The app in context: what it is, what its devices record, and who can download it. */
const appSettingsRoutes: Router.RouteParameters[] = [
  {
    name: "app-settings",
    path: "/app-settings/",
    async: lazyRoute(() => import("@/modules/appsettings/views/AppSettingsView.vue")),
  },
  {
    name: "app-recording",
    path: "/app-settings/recording/",
    async: lazyRoute(() => import("@/modules/appsettings/views/RecordingRulesView.vue")),
  },
  {
    name: "app-share-links",
    path: "/app-settings/links/",
    async: lazyRoute(() => import("@/modules/appsettings/views/ShareLinksView.vue")),
  },
];

export default appSettingsRoutes;
