import { request, type Credentials } from "./http";
import type {
  EventPage,
  ServerActivityEvent,
  ServerDevice,
  ServerDeviceDetail,
  ServerDeviceEvent,
} from "./fleet.types";

/** An app's devices, one device's detail and timeline, and the app-wide update activity. */
export const fleetApi = {
  devices: (credentials: Credentials, appId: string, limit = 200) =>
    request<{ devices: ServerDevice[]; total: number }>(
      credentials,
      "GET",
      `/api/apps/${appId}/devices?limit=${limit}`,
    ),

  device: (credentials: Credentials, deviceId: string) =>
    request<ServerDeviceDetail>(credentials, "GET", `/api/devices/${deviceId}`),

  deviceEvents: (credentials: Credentials, deviceId: string, limit = 100) =>
    request<EventPage<ServerDeviceEvent>>(
      credentials,
      "GET",
      `/api/devices/${deviceId}/events?limit=${limit}`,
    ),

  activity: (credentials: Credentials, appId: string, limit = 100) =>
    request<EventPage<ServerActivityEvent>>(
      credentials,
      "GET",
      `/api/apps/${appId}/device-events?limit=${limit}`,
    ),
};
