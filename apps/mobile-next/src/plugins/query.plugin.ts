import { VueQueryPlugin } from "@tanstack/vue-query";
import type { Plugin } from "vue";
import { queryClient } from "@/shared/query/queryClient";

/** Installs the app's single query client, the one module code also reaches without injection. */
export const queryPlugin: Plugin = {
  install(app) {
    app.use(VueQueryPlugin, { queryClient, enableDevtoolsV6Plugin: false });
  },
};
