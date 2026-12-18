import type { AppRole } from "@capuchoo/core";
import type { Component } from "vue";
import OverviewOutline from "~icons/material-symbols/space-dashboard-outline-rounded";
import OverviewFilled from "~icons/material-symbols/space-dashboard-rounded";
import BuildsOutline from "~icons/material-symbols/deployed-code-outline-rounded";
import BuildsFilled from "~icons/material-symbols/deployed-code-rounded";
import ChannelsOutline from "~icons/material-symbols/alt-route-rounded";
import ChannelsFilled from "~icons/material-symbols/alt-route-rounded";
import SessionsOutline from "~icons/material-symbols/play-circle-outline-rounded";
import SessionsFilled from "~icons/material-symbols/play-circle-rounded";
import ErrorsOutline from "~icons/material-symbols/bug-report-outline-rounded";
import ErrorsFilled from "~icons/material-symbols/bug-report-rounded";

export type TabId = "overview" | "builds" | "channels" | "sessions" | "errors";

export interface TabDefinition {
  /** Also the tab's DOM id (`view-<id>`) and the first segment of its route. */
  id: TabId;
  labelKey: string;
  /** M3 marks the selected destination with a filled glyph as well as the indicator. */
  icon: Component;
  iconSelected: Component;
  /**
   * The weakest role the section is offered to. A tester installs and reports, so channels and
   * errors - where a developer works - would only be noise in their bar.
   */
  minRole: AppRole;
}

/**
 * The sections of the app in context, in the bottom bar. Everything that is not about the current
 * app - switching account, organization or app, downloads, settings - lives in the drawer.
 */
export const tabs: readonly TabDefinition[] = [
  {
    id: "overview",
    labelKey: "tabs.overview",
    icon: OverviewOutline,
    iconSelected: OverviewFilled,
    minRole: "viewer",
  },
  {
    id: "builds",
    labelKey: "tabs.builds",
    icon: BuildsOutline,
    iconSelected: BuildsFilled,
    minRole: "viewer",
  },
  {
    id: "channels",
    labelKey: "tabs.channels",
    icon: ChannelsOutline,
    iconSelected: ChannelsFilled,
    minRole: "developer",
  },
  {
    id: "sessions",
    labelKey: "tabs.sessions",
    icon: SessionsOutline,
    iconSelected: SessionsFilled,
    minRole: "tester",
  },
  {
    id: "errors",
    labelKey: "tabs.errors",
    icon: ErrorsOutline,
    iconSelected: ErrorsFilled,
    minRole: "developer",
  },
];

export const START_TAB: TabId = "overview";
