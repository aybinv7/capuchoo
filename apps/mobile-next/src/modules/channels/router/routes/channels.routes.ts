import type { Router } from "framework7/types";
import { lazyRoute } from "@/shared/utils/lazyRoute";

const channelsRoutes: Router.RouteParameters[] = [
  {
    name: "channels",
    path: "/channels/",
    async: lazyRoute(() => import("@/modules/channels/views/ChannelsView.vue")),
  },
];

export default channelsRoutes;
