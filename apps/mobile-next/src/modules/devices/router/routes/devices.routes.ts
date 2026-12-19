import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

/** The fleet of the app in context: its devices, one device, and what they all did lately. */
const devicesRoutes: Router.RouteParameters[] = [
  {
    name: "devices",
    path: "/devices/",
    async: lazyRoute(() => import("@/modules/devices/views/DevicesView.vue")),
  },
  {
    name: "device-activity",
    path: "/devices/activity/",
    async: lazyRoute(() => import("@/modules/devices/views/ActivityView.vue")),
  },
  {
    name: "device",
    path: "/devices/:id/",
    async: lazyRoute(() => import("@/modules/devices/views/DeviceDetailView.vue")),
  },
];

export default devicesRoutes;
