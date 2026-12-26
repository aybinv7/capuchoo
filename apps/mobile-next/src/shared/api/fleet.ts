import { request, type Credentials } from "./http";
import type {
  EventPage,
  ServerActivityEvent,
  ServerDevice,
  ServerDeviceDetail,
  ServerDeviceEvent,
} from "./fleet.types";

export interface DeviceQuery {
  limit?: number;
  /** Only devices heard from in the last so many days. */
  activeDays?: number | null;
  channelId?: string | null;
  /** The web version they run; `builtin` for the ones that never applied a bundle. */
  version?: string | null;
}

export interface ActivityQuery {
  limit?: number;
  category?: string | null;
}

/** An app's devices, one device's detail and timeline, and the app-wide update activity. */
export const fleetApi = {
  devices: (credentials: Credentials, appId: string, options: DeviceQuery = {}) => {
    const query = new URLSearchParams({ limit: String(options.limit ?? 200) });
    if (options.activeDays) query.set("active_days", String(options.activeDays));
    if (options.channelId) query.set("channel_id", options.channelId);
    if (options.version) query.set("version", options.version);
    return request<{ devices: ServerDevice[]; total: number }>(
      credentials,
      "GET",
      `/api/apps/${appId}/devices?${query.toString()}`,
    );
  },

  device: (credentials: Credentials, deviceId: string) =>
    request<ServerDeviceDetail>(credentials, "GET", `/api/devices/${deviceId}`),

  deviceEvents: (credentials: Credentials, deviceId: string, limit = 100) =>
    request<EventPage<ServerDeviceEvent>>(
      credentials,
      "GET",
      `/api/devices/${deviceId}/events?limit=${limit}`,
    ),

  activity: (credentials: Credentials, appId: string, options: ActivityQuery = {}) => {
    const query = new URLSearchParams({ limit: String(options.limit ?? 100) });
    if (options.category) query.set("category", options.category);
    return request<EventPage<ServerActivityEvent>>(
      credentials,
      "GET",
      `/api/apps/${appId}/device-events?${query.toString()}`,
    );
  },
};
