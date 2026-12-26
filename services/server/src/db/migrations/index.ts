import type { Migration } from "kysely/migration";
import * as initial from "./0001_initial";
import * as ciProviders from "./0002_ci_providers";
import * as jobLogs from "./0003_job_logs";
import * as deviceDetail from "./0004_device_detail";
import * as recordings from "./0005_recordings";
import * as recorderHealth from "./0006_recorder_health";
import * as sourceMaps from "./0007_source_maps";
import * as recordingIssues from "./0008_recording_issues";
import * as notifications from "./0009_notifications";
import * as appIcons from "./0010_app_icons";
import * as appSettings from "./0011_app_settings";
import * as shareLinks from "./0012_share_links";
import * as deviceStableKey from "./0013_device_stable_key";
import * as deviceModels from "./0014_device_models";
import * as sharedBuilds from "./0015_shared_builds";

/** Every migration, in order. Names are permanent once applied anywhere. */
export const migrations: Record<string, Migration> = {
  "0001_initial": initial,
  "0002_ci_providers": ciProviders,
  "0003_job_logs": jobLogs,
  "0004_device_detail": deviceDetail,
  "0005_recordings": recordings,
  "0006_recorder_health": recorderHealth,
  "0007_source_maps": sourceMaps,
  "0008_recording_issues": recordingIssues,
  "0009_notifications": notifications,
  "0010_app_icons": appIcons,
  "0011_app_settings": appSettings,
  "0012_share_links": shareLinks,
  "0013_device_stable_key": deviceStableKey,
  "0014_device_models": deviceModels,
  "0015_shared_builds": sharedBuilds,
};
