import type { Component } from "vue";
import Delivered from "~icons/material-symbols/check-circle-outline-rounded";
import Failed from "~icons/material-symbols/error-outline-rounded";
import Check from "~icons/material-symbols/sync-rounded";
import Downloading from "~icons/material-symbols/download-rounded";
import Lifecycle from "~icons/material-symbols/power-settings-new-rounded";

export const EVENT_ICONS: Record<string, Component> = {
  delivered: markRaw(Delivered),
  failed: markRaw(Failed),
  check: markRaw(Check),
  downloading: markRaw(Downloading),
  lifecycle: markRaw(Lifecycle),
};

export const EVENT_TONES: Record<string, string> = {
  delivered: "bg-success-container text-on-success-container",
  failed: "bg-rec-container text-on-rec-container",
  downloading: "bg-select-container text-on-select-container",
  check: "bg-surface-container-highest text-on-surface-variant",
  lifecycle: "bg-surface-container-highest text-on-surface-variant",
};

export const KNOWN_CATEGORIES = ["delivered", "failed", "check", "downloading", "lifecycle"];
