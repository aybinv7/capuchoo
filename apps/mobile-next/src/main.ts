import Framework7 from "framework7/lite";
import Tabs from "framework7/components/tabs";
import Framework7Vue from "framework7-vue";

import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./assets/css/app.css";
import "./assets/css/m3e.css";

import { notifyAppReady } from "@capuchoo/updater";
import App from "./App.vue";
import { selfUpdates } from "./app/selfUpdate.config";
import { i18n } from "./plugins/i18n.plugin";
import { m3e } from "./plugins/m3e.plugin";
import { queryPlugin } from "./plugins/query.plugin";
import { renderBootstrapError } from "./plugins/bootstrapError";
import { sqlitePlugin } from "./plugins/sqlite.plugin";
import { startTheme } from "./shared/composables/theme/useThemeSettings";
import { restoreSession } from "./shared/session/useSession";

Framework7.use([Tabs]);
Framework7.use(Framework7Vue);

/**
 * The theme starts first, so even the bootstrap error screen is drawn in the user's colours and
 * mode. The database opens before mount so the first screen never renders against a missing
 * schema, and the vault is read before it so the shell starts in the context it was left in. If
 * either fails, `renderBootstrapError` takes the screen instead of leaving an empty `#app`.
 */
async function bootstrap(): Promise<void> {
  startTheme();
  try {
    await sqlitePlugin();
    await restoreSession();
  } catch (error) {
    renderBootstrapError(error);
    return;
  }

  const app = createApp(App);
  app.use(i18n);
  app.use(m3e);
  app.use(queryPlugin);
  app.mount("#app");
}

void notifyAppReady();
if (selfUpdates.enabled)
  void import("./plugins/recorder.plugin")
    .then((plugin) => plugin.startRecorder())
    .catch((error: unknown) => console.warn("[recorder] could not start", error));
void bootstrap();
