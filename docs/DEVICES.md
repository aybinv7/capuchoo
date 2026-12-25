# Devices

What a device tells the server, what the dashboard shows of it, and the attributes an app attaches
so a tester can tell whose tablet is whose.

## What a device reports

- **Each update check** (`POST /api/update`) upserts the `devices` row: versions, OS, model,
  channel, memory, optional location, and the device's **attributes** when the app set some.
- **Each event** (`POST /api/stats`, `POST /api/native-updates/log`) becomes a `device_events` row:
  checks, downloads, deliveries, failures, rollbacks, lifecycle. They are classified by
  `classifyUpdateEvent` in core (`check`, `downloading`, `delivered`, `failed`, `cancelled`,
  `lifecycle`, `other`) and kept `DEVICE_EVENT_RETENTION_DAYS` days.
- **Attributes on their own** (`POST /api/device_attributes`) - sent the moment the app sets them,
  so a tester sees the signed-in user without waiting for the next check.

## One phone, one device

`device_id` comes from the OTA plugin, which makes a random one and keeps it in the app's own
storage, so on Android uninstalling the app makes the same phone report a new id. Each reinstall
used to add another device.

`@capuchoo/updater` and the Android library therefore also send a `stableKey`: the SHA-256 of
`<bundle id>:<ANDROID_ID>`. Android gives every app its own `ANDROID_ID` per signing key and keeps
it across a reinstall, and the hash means the id itself never leaves the phone. When a new
`device_id` arrives with a key the app already knows, the server keeps the existing row - its
history, sessions, assigned channel and recording rule - and gives it the new id. The channel the
device chose for itself is not kept: the reinstalled app has forgotten that choice.

What it does not do:

- It works from the first check an app makes with an updater that sends the key, and in a Capacitor
  app only with `@capacitor/device` installed. Rows created before that carry no key, so old
  duplicates stay until someone removes them.
- A debug and a release build are signed differently, so they are two devices.
- Emulators send no key, because images share an `ANDROID_ID`. A factory reset makes a new device.
- iOS sends no key and needs none: the plugin keeps its id in the keychain, which survives a
  reinstall.
- Devices are never merged by model or by name. A fleet is full of identical phones.

The key is not returned by any endpoint.

## Model names

Android reports a model code (`24117RN76G`), not the name on the box. The server resolves it to
`model_name` (`Redmi Note 14`) from Google's public list of Play-certified devices, which it
downloads at most once a week and keeps in `device_models`. Every answer that describes a device or
a session carries both, and device search matches both.

`model_name` is null when the list does not know the code, and for iOS. Clients then show the maker
and the code. `deviceLabel` and `modelLabel` in core are the only place that order is decided.
`DEVICE_CATALOGUE_URL` points the download elsewhere, or turns it off; see
[SELF-HOSTING.md](./SELF-HOSTING.md).

## Attributes

App-defined key/value pairs, set from the app with `@capuchoo/updater`:

```ts
import { setDeviceAttributes, clearDeviceAttributes } from "@capuchoo/updater";

await setDeviceAttributes({ rep: "K. Haddad", employeeId: "E-1042", route: "Oran West" });
await setDeviceAttributes({ route: null }); // removes one key
await clearDeviceAttributes(); // on sign-out
```

Limits (`DEVICE_ATTRIBUTE_LIMITS` in core): 20 keys; a key starts with a letter and is at most 40
characters of letters, digits, `_`, `.`, `-`; a value is a string (at most 200 characters), a finite
number or a boolean; 4 KiB in all. Anything else is dropped, never stored half-valid.

**These are often personal data.** A name, a phone number or an employee id identifies a person, and
Law 18-07 applies to storing it. Prefer an opaque id the team can look up over a name or a phone
number, never send credentials, and clear the attributes on sign-out. Attributes are visible to
every member of the app, are searchable, and are deleted with the device.

## API

| Method | Path                                                                         | Who    | Answer                                                                                                                                                                              |
| ------ | ---------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/apps/:id/devices?search=&channel_id=&active_days=`                     | viewer | `{ devices: Device[], total }` - `search` also matches attribute values; `version=` (exact, `builtin` for none) and `behind=true` (not on their channel's current bundle) narrow it |
| GET    | `/api/devices/:id`                                                           | viewer | `DeviceDetail`                                                                                                                                                                      |
| GET    | `/api/devices/:id/events?before=&limit=&category=&from=&to=`                 | viewer | `{ events: DeviceEvent[], next: string \| null }`                                                                                                                                   |
| GET    | `/api/devices/:id/activity?from=&to=&bucket=&tz=`                            | viewer | `DeviceActivity`                                                                                                                                                                    |
| GET    | `/api/apps/:id/device-events?before=&limit=&category=&channel_id=&from=&to=` | viewer | `{ events: Array<DeviceEvent & { device: DeviceRef \| null }>, next }`                                                                                                              |
| POST   | `/api/device_attributes`                                                     | device | `{ app_id, device_id, attributes }` -> `{ status, attributes }`                                                                                                                     |

```ts
interface Device {
  // ...existing columns...
  /** What the model is sold as; null when unknown. */
  model_name: string | null;
  attributes: Record<string, string | number | boolean> | null;
  attributes_updated_at: string | null;
}

interface DeviceDetail extends Device {
  retention_days: number;
  channel: { id: string; name: string; environment: string } | null;
  assigned_channel: { id: string; name: string } | null;
  summary: {
    days: 30;
    checks: number;
    delivered: number;
    failed: number;
    last_delivered: { version: string | null; at: string } | null;
    last_failure: { action: string; error: string | null; at: string } | null;
  };
}

interface DeviceActivity {
  from: string; // ISO instant, inclusive
  to: string; // ISO instant, exclusive
  bucket: "hour" | "day";
  tz: string; // IANA zone the buckets were cut in
  totals: Record<DeviceEvent["category"], number>;
  /** Only buckets with events; the client zero-fills. `at` is the bucket's local start in `tz`. */
  series: Array<{ at: string } & Partial<Record<DeviceEvent["category"], number>>>;
}

interface DeviceEvent {
  id: string;
  kind: "ota" | "native" | "check";
  action: string;
  category: "check" | "downloading" | "delivered" | "failed" | "cancelled" | "lifecycle" | "other";
  status: string | null;
  version_from: string | null;
  version_to: string | null;
  version_code_to: number | null;
  error: string | null;
  channel_id: string | null;
  channel_name: string | null;
  created_at: string;
}

interface DeviceRef {
  id: string;
  device_id: string;
  custom_id: string | null;
  device_name: string | null;
  manufacturer: string | null;
  model: string | null;
  model_name: string | null;
  attributes: Record<string, string | number | boolean> | null;
}
```

`before` is an opaque cursor from `next`. `limit` defaults to 100, at most 500. An unknown
`category` is a 400, not an empty page. `from` (inclusive) and `to` (exclusive) are ISO instants;
either may be omitted.

`activity` requires `from` and `to`, at most 366 days apart; `bucket` is `day` (default) or `hour`,
and `hour` is refused beyond 7 days. `tz` is an IANA zone (default `UTC`) so "today" and day
boundaries are the viewer's, not the server's. `at` is `YYYY-MM-DD` for days and `YYYY-MM-DDTHH` for
hours, local to `tz`. `DeviceDetail` also carries `retention_days`, the oldest a range can usefully
start.

## Where the plugin's statistics show

Every event the plugin sends lands in two places: the device's own timeline on its detail page, and
the app-wide **Activity** feed, which lists every device's events newest first and filters by
category and channel. The Statistics page shows the same events aggregated.

## Behaviour worth knowing

- An update check carries the attributes whenever the app has ever set them, `{}` included, so a
  clear that never reached the server is still applied by the next check. A check that omits them
  keeps what is stored.
- `setDeviceAttributes` saves locally first and sends without waiting. A 404 (the device has not
  checked in yet) and a network failure are both left to the next check to reconcile.
- Patches are applied in call order, so two quick calls never lose a key.

## Channel insights

What a channel's devices report, seen from the channel.

| Method | Path                                                | Who    | Answer                                  |
| ------ | --------------------------------------------------- | ------ | --------------------------------------- |
| GET    | `/api/channels/:id/activity?from=&to=&bucket=&tz=`  | viewer | `DeviceActivity`, scoped to the channel |
| GET    | `/api/channels/:id/rollout?tz=`                     | viewer | `ChannelRollout`                        |
| GET    | `/api/apps/:id/builds?channel_id=&scope=top&limit=` | viewer | builds that deployed to the channel     |

```ts
interface ChannelRollout {
  current: {
    bundle_id: string;
    version: string;
    delivered_at: string | null; // the last pointer move to this bundle
    delivered_by: string | null;
    from_version: string | null;
    rollback: boolean; // the move was a rollback
  } | null;
  devices: number; // devices whose resolved channel is this one
  on_current: number;
  /** Largest first, at most 6 versions then an `other` row; `builtin` = no bundle applied. */
  mix: Array<{ version: string; devices: number; current: boolean }>;
  /** Up to 8 devices not on the current version, most recently seen first. */
  behind: Array<DeviceRef & { version_name: string | null; last_seen_at: string }>;
  /** Cumulative devices that took the current version, per local day since its delivery (60 days max). */
  curve: Array<{ day: string; devices: number }>;
  tz: string;
}
```

`curve` counts a device on the first `delivered` event for the current version on this channel, so a
device that already ran it before the delivery is in `on_current` but not in the curve.
