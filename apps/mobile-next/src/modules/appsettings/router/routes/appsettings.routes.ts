import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

/** The app in context: its settings, what its devices record, and who can download it. */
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
  {
    name: "app-config",
    path: "/app-settings/config/",
    async: lazyRoute(() => import("@/modules/appsettings/views/RemoteConfigView.vue")),
  },
  {
    name: "app-new-setting",
    path: "/app-settings/new-setting/",
    async: lazyRoute(() => import("@/modules/appsettings/views/NewSettingView.vue")),
  },
  {
    name: "app-setting",
    path: "/app-settings/config/:settingKey/",
    async: lazyRoute(() => import("@/modules/appsettings/views/SettingDetailView.vue")),
  },
  {
    name: "app-edit-setting",
    path: "/app-settings/config/:settingKey/edit/",
    async: lazyRoute(() => import("@/modules/appsettings/views/EditSettingView.vue")),
  },
];

export default appSettingsRoutes;
