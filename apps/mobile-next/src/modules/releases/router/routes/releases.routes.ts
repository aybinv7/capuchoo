import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

/** Builds and channels are one module: a build is delivered to a channel, a channel serves builds. */
const releasesRoutes: Router.RouteParameters[] = [
  {
    name: "builds",
    path: "/builds/",
    async: lazyRoute(() => import("@/modules/releases/views/BuildsView.vue")),
  },
  {
    name: "run",
    path: "/builds/runs/:id/",
    async: lazyRoute(() => import("@/modules/releases/views/RunDetailView.vue")),
  },
  {
    name: "build",
    path: "/builds/:kind/:id/",
    async: lazyRoute(() => import("@/modules/releases/views/BuildDetailView.vue")),
  },
  {
    name: "channels",
    path: "/channels/",
    async: lazyRoute(() => import("@/modules/releases/views/ChannelsView.vue")),
  },
  {
    name: "channel",
    path: "/channels/:id/",
    async: lazyRoute(() => import("@/modules/releases/views/ChannelDetailView.vue")),
  },
];

export default releasesRoutes;
