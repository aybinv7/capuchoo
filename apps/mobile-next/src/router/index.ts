import type { Router } from "framework7/types";
import accountsRoutes from "@/modules/accounts/router/routes/accounts.routes";
import appSettingsRoutes from "@/modules/appsettings/router/routes/appsettings.routes";
import devicesRoutes from "@/modules/devices/router/routes/devices.routes";
import downloadsRoutes from "@/modules/downloads/router/routes/downloads.routes";
import errorsRoutes from "@/modules/errors/router/routes/errors.routes";
import inboxRoutes from "@/modules/inbox/router/routes/inbox.routes";
import overviewRoutes from "@/modules/overview/router/routes/overview.routes";
import releasesRoutes from "@/modules/releases/router/routes/releases.routes";
import sessionsRoutes from "@/modules/sessions/router/routes/sessions.routes";
import settingsRoutes from "@/modules/settings/router/routes/settings.routes";
import globalRoutes from "./global/global.routes";

/**
 * Each module owns its routes; this only orders them. The catch-all is last because Framework7
 * takes the first match.
 */
const routes: Router.RouteParameters[] = [
  ...overviewRoutes,
  ...releasesRoutes,
  ...sessionsRoutes,
  ...errorsRoutes,
  ...devicesRoutes,
  ...appSettingsRoutes,
  ...accountsRoutes,
  ...downloadsRoutes,
  ...inboxRoutes,
  ...settingsRoutes,
  ...globalRoutes,
];

export default routes;
