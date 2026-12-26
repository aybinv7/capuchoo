/** One row of `GET /api/apps/:id/devices`. */
export interface ServerDevice {
  id: string;
  app_id: string;
  device_id: string;
  custom_id: string | null;
  platform: "android" | "ios" | "web";
  is_emulator: boolean | null;
  version_name: string | null;
  version_builtin: string | null;
  version_code: number | null;
  version_os: string | null;
  channel_id: string | null;
  channel_name: string | null;
  device_name: string | null;
  manufacturer: string | null;
  model: string | null;
  /** What the model is sold as; absent from servers before 0014 and for codes nobody named. */
  model_name?: string | null;
  attributes: Record<string, unknown> | null;
  last_seen_at: string;
  created_at: string;
}

export interface DeviceSummary {
  days: number;
  checks: number;
  delivered: number;
  failed: number;
  last_delivered: { version: string | null; at: string } | null;
  last_failure: { action: string; error: string | null; at: string } | null;
}

/** `GET /api/devices/:id`. */
export interface ServerDeviceDetail extends ServerDevice {
  summary: DeviceSummary | null;
}

/** One row of `GET /api/devices/:id/events`. */
export interface ServerDeviceEvent {
  id: string;
  kind: string;
  action: string;
  category: string;
  status: string | null;
  version_from: string | null;
  version_to: string | null;
  error: string | null;
  created_at: string;
}

export interface ServerDeviceRef {
  id: string;
  custom_id: string | null;
  device_name: string | null;
  manufacturer?: string | null;
  model: string | null;
  model_name?: string | null;
  attributes?: Record<string, unknown> | null;
}

/** One row of `GET /api/apps/:id/device-events`. */
export interface ServerActivityEvent extends ServerDeviceEvent {
  device: ServerDeviceRef | null;
}

export interface EventPage<E> {
  events: E[];
  next: string | null;
}
