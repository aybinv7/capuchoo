# Capuchoo server

`services/server` (`@capuchoo/server`): Node 22+, Hono, Kysely over PostgreSQL. One process serves
the device API, the CLI API and the dashboard API. The dashboard is a separate static site whose
host proxies `/api` here, so it is still same-origin to the browser: the session is an httpOnly
cookie. The management API also answers CORS for any origin without credentials, for the phone app's
Bearer-token `fetch`; that never lets another origin use the cookie. When that proxy rewrites the
host (a static-site `/api` rewrite), list the dashboard origin in `ALLOWED_ORIGINS`.

## Delivery model

- An **artefact** (OTA bundle or native build) belongs to an app and a flavour. It is uploaded once.
- A **channel** is a pointer: `current_bundle_id` and `current_native_id`. Delivering means moving a
  pointer. Every pointer write goes through `canPoint` in `@capuchoo/core`.
- A channel serves artefacts of its own flavour, unless the app builds once for every channel (see
  below).
- A channel's `environment` is fixed once it has pointed at anything.
- `kind: "release"` channels (`dev`, `staging`, `prod`) take uploads. `kind: "client"` channels
  (`prod-acme`) have a `base_channel_id` and only point at artefacts their base has served.
- A device's channel is resolved server-side: dashboard assignment, then self-set (only when the
  channel allows it), then the channel the build reports. One APK serves every client.
- `paused` stops a channel serving anything. `allow_downgrade` is set by a rollback, so devices
  accept a lower version.

### One build for every channel

By default `canPoint` refuses another flavour's artefact (`flavour-mismatch`): the staging build may
talk to another server, carry other keys or have another application id. An app whose flavours are
the same program can turn that off with `PUT /api/apps/:id` `{ shared_builds: true }` (admin,
audited), and what was tested on `dev` is then promoted to `staging` and `prod` by moving a pointer.
An app with an identifier bound to one flavour is refused (`separate_apps`), and while the setting
is on no such identifier can be added (`shared_builds`).

**Numbering.** Native builds are normally counted per flavour, so dev and prod can each have a build
40, two different files. Turning the setting on stores `apps.shared_builds_from`: one more than the
highest build number the app has in any flavour. From there every native build takes one number for
all flavours (`native_builds.shared_code`, unique per app and platform).

- The migration (`0015_shared_builds`) renumbers nothing and changes no app: existing builds keep
  their number and stay on their own channel (`before-shared-numbers`), so an old clash cannot get
  in the way.
- An upload below the first shared number is refused with `below_shared_numbers`, and one that takes
  a used number with `version_exists`. Both name the next free number. Two uploads that race for a
  number are settled by the app's row lock and the unique index: one gets it.
- Turning the setting off keeps the numbers taken. Turning it on again starts above everything.

**Names.** A build keeps its name when it is promoted: the version is inside the file. So the CLI
stops naming builds after a channel for such an app: `-v auto` gives `1.5.1`, not `1.5.1-dev.3`, on
every channel. It takes package.json's version while nothing published reaches it, else the patch
after the highest one published. A build named `-dev.N` before that, or by hand, keeps its name on
`prod`; the dashboard says so before it is promoted.

**What still has to hold** when a channel takes another flavour's artefact:

- A native build is signed with the certificate of the one the channel serves
  (`signed-differently`), since Android refuses to install it over that one otherwise. Uploads are
  held to production's certificate on every channel.
- A bundle's minimum native build is one of the shared numbers, or none (`before-shared-numbers`),
  and the channel's own native build satisfies it as always (`native-gate`). A bundle and the native
  build it needs can move together in one call.
- A rollback goes to something this channel has served (`never-served-here`).
- Whoever moves it, or edits it once a channel serves it, has the delivery role of that channel.

A promoted build keeps describing itself as what it was built as, `isProd: false` included. A
channel with `allow_dev` off therefore still serves the phones that run a build it was promoted to
it.

**The channel a phone follows.** The channel's name is compiled into the app, so a phone on `prod`
that installs a build promoted from `dev` starts asking for `dev`. The server answers from what it
delivered instead (`services/channel-resolution.ts`), in this order:

1. the channel assigned in the dashboard;
2. the channel the phone chose for itself, where the channel allows it;
3. for a promoted build that asks for the channel it was built for: the channel the phone already
   followed, when that one served the build, else the furthest release channel that served it (prod,
   then staging, then dev);
4. the channel the build reports. An app that never promoted only ever gets here.

`devices.followed_channel_id` is the channel of steps 3 and 4: where a phone returns once an
assignment or its own choice is cleared, and what a reinstalled phone with the same stable key
keeps. Recording rules use the same order. One case needs a hand: a tester's new phone that
installs, from the dev page, a build prod already serves joins `prod`. Assign it, or let it choose.

The answer to every check names the channel in `served_channel`. `getServedChannel()` in the updater
returns it, and `GET /api/settings?channel=` has to be asked with it: that endpoint is public and
cached, it does not know which phone asks.

## Roles

Org roles `owner > admin > member`; app roles `admin > developer > tester > viewer`. Org owner/admin
count as app admin. An API key can be restricted to one app and capped at a role (`effectiveRole`).
Rules:

| Action                                                            | Needs                                |
| ----------------------------------------------------------------- | ------------------------------------ |
| read an app, its channels, devices, stats                         | viewer                               |
| upload to a dev/staging channel, point dev/staging                | developer                            |
| upload to or point a prod or client channel, rollback, pause      | admin                                |
| manage channels, identifiers, permissions, keys scoped to the app | admin                                |
| change a remote setting where production keeps what it has        | developer                            |
| change what production is served by a remote setting              | the role that delivers to production |
| add, edit or delete a remote setting                              | admin                                |
| see an app's share links, or turn one off                         | developer                            |
| make a share link                                                 | the role that delivers there         |
| delete an app, manage org members                                 | org admin; ownership transfer: owner |

Signup is off (`SIGNUP=closed`). The first instance admin comes from `BOOTSTRAP_ADMIN_EMAIL` /
`BOOTSTRAP_ADMIN_PASSWORD` on an empty database; everyone else is invited.

## Release signing

ECDSA P-256 / SHA-256 through WebCrypto, so Node and the WebView share one implementation in core.

```
payload   = "capuchoo-release-v1\n" + kind + "\n" + appId + "\n" + platform + "\n"
            + version + "\n" + (versionCode ?? "") + "\n" + sha256hex
signature = base64url(IEEE P1363 r||s)
publicKey = base64(SPKI DER)
```

`kind` is `ota` or `native`; `appId` is the app's primary bundle id. The CLI signs with
`CAPUCHOO_SIGNING_KEY` (base64 PKCS#8) or `.capuchoo/signing-key.pem` (git-ignored). The server
stores the app's public key, refuses a bad signature, and refuses an unsigned upload when the app
has `require_signature`. The update response carries `signature`; the updater verifies it against
the public key baked into the build before applying anything.

## Wire compatibility

Device endpoints are unchanged: `POST /api/update`, `POST /api/stats`,
`GET|POST|PUT|DELETE /api/channel_self`, `POST /api/native-updates/log`. OTA responses gain
`signature`; native payloads gain `checksum` (sha256) and `signature`.

CLI endpoints keep the paths and shapes of `packages/cli/src/services/cloud.ts`, with these
additions:

| Method | Path                                     | Body / result                                                              |
| ------ | ---------------------------------------- | -------------------------------------------------------------------------- |
| POST   | `/api/channels/:id/point`                | `{ bundle_id?, native_id?, rollback?, reason? }` → channel                 |
| POST   | `/api/channels/:id/pause` / `resume`     | → channel                                                                  |
| GET    | `/api/channels/:id/history`              | pointer moves, newest first                                                |
| GET    | `/api/apps/:id/artefacts`                | bundles and native builds, eligible channels                               |
| POST   | `/api/apps/:id/builds`                   | `{ kind, channel, version, source, commit, ref, pipeline_url }` → `{ id }` |
| POST   | `/api/builds/:id/events`                 | `{ step, status: running\|succeeded\|failed\|skipped, message }`           |
| POST   | `/api/builds/:id/finish`                 | `{ status, bundle_id?, native_id?, error? }`                               |
| GET    | `/api/apps/:id/stream`                   | SSE: `build`, `build_event`, `build_job`, `channel`, `device`              |
| GET    | `/api/apps/:id/poll?after=&wait=&types=` | The same events as a long poll, for paths that buffer streams (see below)  |
| POST   | `/api/integrations/gitlab/:appId`        | GitLab webhook, `X-Gitlab-Token`                                           |
| POST   | `/api/integrations/github/webhook`       | GitHub App webhook, `X-Hub-Signature-256`                                  |

`POST /api/apps/:id/builds` also takes `ci: { provider, run_id, run_attempt, job }`, attaching the
deploy to the CI run it runs in. Everything about CI providers - the GitHub App, installations,
starting runs, the setup pull request - is in [CI-PROVIDERS.md](./CI-PROVIDERS.md). | PUT |
`/api/apps/:id/signing` | `{ public_key, require_signature }` |

Uploads (`/api/admin/upload`, `/api/admin/native-upload`) are authorized before the body is read and
streamed to storage while hashed. They accept `signature`, `build_id`, `flavour` (required) and, for
native, `signing_cert_sha256`; the server refuses a native build whose certificate differs from the
app's previous release unless `allow_cert_change=true` is sent by an admin. The previous release is
the flavour's own, or any channel's when the app builds once for every channel.

## Session recording

Devices: `POST /api/recording/policy` (`{ appId, deviceId, platform, versionName, channel, known }`
→ `{ policy, known_assets }` or `{ unchanged, version }`), `POST /api/recording/segments` (gzip
NDJSON, metadata in `x-capuchoo-recording`), `POST /api/recording/assets` (raw file, metadata in
`x-capuchoo-asset`). Dashboard and phone: `GET /api/apps/:id/recordings` (`errors=true`,
`reports=true` for sessions sent with a note, `version`, `device_id`, `before` cursor),
`GET|DELETE /api/recordings/:id`, `GET /api/recordings/:id/segments/:seq` (served
`content-encoding: gzip`), `GET /api/recording-assets/:id`, `GET|PUT /api/apps/:id/recording-rules`,
`DELETE /api/recording-rules/:id`, `GET /api/devices/:id/recording-policy`. A session, and each
session of an error, carries `attributes`: what the app has on that phone now, such as the name and
email of who is signed in - not of who was when it was recorded. A stored segment emits a
`recording` live event. The design is in [RECORDING.md](./RECORDING.md).

## Remote settings

What an app reads while it runs, changed without a release. Each setting has a key, a kind
(`boolean`, `integer` with an optional least and most, `choice` out of a list, or `text`), a
description, a default for every channel, and a value of its own on any channel that needs one.

An installed app, or its server, asks for them:

```
GET /api/settings?app_id=com.acme.app&channel=prod
→ 200 { "settings": { "photosPerPost": 10, "newCheckout": false } }
```

No credential: anyone who knows an app id can read its settings, so **never put a secret in one**.
An app nobody registered or that has none gets `{ "settings": {} }`, and an unknown or missing
channel gets the defaults, so asking is never an error. The answer is
`Cache-Control: public, max-age=60` with an `ETag`, and `304` on `If-None-Match`. An app keeps a
built-in value for each key, uses it until an answer comes and whenever the value is not one it
knows, and ignores keys it does not read. The same values are in the `config` of an update response.

| Method | Path                                  | Who                 | Body / result                                                           |
| ------ | ------------------------------------- | ------------------- | ----------------------------------------------------------------------- |
| GET    | `/api/settings?app_id=&channel=`      | anyone              | `{ settings }`                                                          |
| GET    | `/api/apps/:id/settings`              | viewer              | `{ settings, untyped }`                                                 |
| POST   | `/api/apps/:id/settings`              | admin               | `{ key, kind, description, minimum, maximum, choices, value, confirm }` |
| PATCH  | `/api/apps/:id/settings/:key`         | admin               | `{ revision, description?, minimum?, maximum?, choices? }`              |
| PUT    | `/api/apps/:id/settings/:key/value`   | see [Roles](#roles) | `{ revision, channel, value, confirm }`                                 |
| DELETE | `/api/apps/:id/settings/:key`         | admin               | `?revision=&confirm=` → `204`                                           |
| GET    | `/api/apps/:id/settings/:key/history` | viewer              | who changed it, from what to what, newest first                         |

- `channel: null` is the default; `value: null` takes a channel's own value away.
- `revision` is the one the change was made from. If somebody changed the setting since, the answer
  is `409 setting_changed` and nothing is written.
- When a production channel would be served something else, `confirm` must be that channel's name,
  or the word `production` when there are several. Otherwise the answer is `409 confirm_production`
  with the words expected and every channel's value before and after.
- The key and the kind never change, because installed apps rely on them. A limit or a choice that a
  saved value would no longer fit is refused (`409 value_does_not_fit`).
- Every change is in the audit log (`setting.create`, `setting.edit`, `setting.value`,
  `setting.clear`, `setting.delete`) with the value before and after, in the same transaction.

The rules are in `@capuchoo/core` (`app-settings.ts`), shared by the server, the dashboard and the
MCP tools. `services/app-settings/change-setting.ts` is the only writer. What a setting is lives in
`app_settings`; its values live in `app_config`, under the environment `all`.

Entries written before settings had types stay in `app_config` and are still managed through
`/api/apps/:id/config`. They come with update responses only, never from `GET /api/settings`. Adding
a setting with the same key gives the entry a type and keeps what each channel gets; from then on
`/config` refuses that key (`409 typed_setting`).

## Share links

A share link lets anyone download an Android build, with no account. Only the phone app makes them
today.

| Method | Path                              | Who                                       | Body / result                           |
| ------ | --------------------------------- | ----------------------------------------- | --------------------------------------- |
| GET    | `/api/apps/:id/share-links`       | developer                                 | `{ links }`, only those that still work |
| POST   | `/api/apps/:id/share-links`       | the role that delivers to the environment | `{ target, id, expires_in_days }` → 201 |
| DELETE | `/api/apps/:id/share-links/:link` | developer                                 | → `204`                                 |
| GET    | `/api/share/<token>`              | anyone holding the link                   | the page, in English, French or Arabic  |
| GET    | `/api/share/<token>/download`     | anyone holding the link                   | `302` to the signed artefact address    |

- `target: "channel"` gives whatever the channel serves when the link is opened. `target: "build"`
  gives that one build for as long as the link lives.
- A link lasts 1 to 90 days, 7 by default. An app has at most 100 active links
  (`409 too_many_links`). The limits are in `@capuchoo/core` (`share-link.ts`).
- Expiry, whether it was turned off, and what the channel serves are read on every request. An
  expired or turned off link answers `410`. A paused channel, one with Android off, or a deleted
  build has nothing to download and answers `404`; the link works again once the channel does.
- Turning a link off stops the page at once. A download address the page already gave out keeps
  working until its own `ARTEFACT_URL_TTL` ends, so keep that short.
- A link belongs to the app, not to who made it: it keeps working when that person leaves. Any
  developer of the app can turn it off. `url` is `null` in the list for a role that could not have
  made that link.
- `share.create` and `share.revoke` are in the audit log. `downloads` counts requests for the file,
  not finished downloads.
- The page is `noindex` and `no-store`, runs no script, and has a limit per address against floods.

The token is the row's id and a 128-bit HMAC over it, under a key derived from `SECRET_KEY`. It is
not stored, so a copy of the database opens nothing, and it is cut out of the server's own logs. A
proxy in front that logs paths does see it. **Changing `SECRET_KEY` ends every link.**

The page is served here rather than by the dashboard, because `/api` is the one path every
deployment routes to this service.

Migration `0012_share_links` only adds a table. To go back to an older server version, start it with
`MIGRATE_ON_BOOT=false`; the table can stay.

## App icons

`icon_url` is the one field clients read. It is either the uploaded icon, served by this server, or
an external `http(s)` URL an admin set through `PUT /api/apps/:id` (`{ icon_url }`). Setting one
clears the other.

| Method | Path                    | Who                     | Body / result                                                    |
| ------ | ----------------------- | ----------------------- | ---------------------------------------------------------------- |
| PUT    | `/api/apps/:id/icon`    | app admin               | raw image bytes, `?source=dashboard\|cli` → app + `changed`      |
| GET    | `/api/apps/:id/icon?v=` | anyone holding the hash | the image, `public, max-age=31536000, immutable`                 |
| GET    | `/api/apps/:id/icon`    | viewer                  | the image, `private, no-cache`, `ETag`, `304` on `If-None-Match` |
| DELETE | `/api/apps/:id/icon`    | app admin               | → `204`                                                          |

The rule is `inspectAppIcon` in `@capuchoo/core`, shared with the CLI: a static PNG, JPEG or WebP,
square, 48 to 1024 px a side, at most 512 KiB. The format comes from the bytes, never the declared
content type. SVG is refused, because it can carry script and sanitising it needs a parser core will
not depend on. The bytes go through the storage driver below, under `app-icons/<app>/<uuid>.<ext>`.
The row keeps `icon_sha256`, `icon_content_type` and `icon_source`. A replaced or removed icon's
blob is deleted after the row moves.

Serialized apps carry an absolute `icon_url` (`PUBLIC_URL/api/apps/:id/icon?v=<sha256[0:16]>`),
`icon_sha256` and `icon_source`. A new icon is a new URL, so caches never serve a stale one. A
request carrying the current `v` needs no credential, and the phone app relies on that: an `<img>`
cannot send a Bearer token. Knowing the hash means a member already read the app, and an old hash
stops working once the icon changes. Uploading bytes the app already has stores nothing and only
records the new `source`.

`icon_source` is who set it: `dashboard` or `cli`. A deploy uploads the flavour's icon only when the
app has none, or on a prod deploy over an icon a deploy set. It never replaces one an admin chose.
`capuchoo app icon` replaces it on purpose.

## Storage

`STORAGE_DRIVER=fs` (default, `STORAGE_DIR`), `s3` (any S3-compatible: MinIO, R2) or `postgres`
(small installs and the free-tier demo). Downloads go through `GET /api/artefacts/:key?exp=&sig=`,
an HMAC link valid for `ARTEFACT_URL_TTL` seconds, with `Range` support so an APK download resumes.

## Operations

`vp run --filter @capuchoo/server migrate` applies Kysely migrations; the server also migrates on
boot unless `MIGRATE_ON_BOOT=false`. `GET /health` is liveness, `GET /ready` checks the database.
Logs are JSON lines with a request id; passwords, tokens, keys and coordinates are redacted.
`DEVICE_EVENT_RETENTION_DAYS` (default 90) bounds telemetry.

## Notifications and push

An upload that does not deliver (`build`), a channel move (`delivery`, `rollback`) and a pause or
resume (`paused`, `resumed`) each write one inbox row per person on the app with at least the kind's
role - `app_permissions` plus the organization's owners and admins - except whoever caused it. The
fan-out runs as a background task after the response, so a notification can never fail or slow the
change it reports. An upload that also delivers says so once, as a delivery.

`/api/me` is the signed-in person's own: `POST`/`DELETE /push-tokens` (one row per phone),
`GET /notifications?before=&limit=`, `GET /notifications/unread`, `POST /notifications/read`
(`{ids}` or `{all: true}`, only the caller's rows), and `GET`/`PUT /notification-preferences/:kind`,
which choose what is pushed - the inbox always gets everything.

Push is FCM HTTP v1, signed with a service account (`FCM_SERVICE_ACCOUNT`: the JSON, or its base64),
no SDK. Without one the inbox still fills and nothing is pushed. A push carries `title_loc_key` /
`body_loc_key`, so the phone shows it in its own language from Android string resources, plus an
English fallback; a token FCM reports unregistered is deleted. Inbox rows older than
`NOTIFICATION_RETENTION_DAYS` (default 90) are pruned with the hourly retention pass.

## Live events behind a buffering proxy

`GET /api/apps/:id/stream` is Server-Sent Events. Some paths hold a streamed response until it ends

- A static host's `/api/*` rewrite held the first byte for 500 seconds, and corporate proxies do the
  same - so the dashboard waits 5 s for the stream's `ready` and otherwise switches the tab to
  `GET /api/apps/:id/poll`. The first call (no `after`) returns a cursor at once; each next call
  returns the app's events after it as soon as there are any, or an empty page after `wait` seconds
  (at most 25). `types=build,channel` answers with and wakes for only those events; the phone uses
  it so a fleet of devices checking in does not wake it. The hub keeps the last 500 events or 5
  minutes per app; a cursor older than that comes back with `reset: true`, and the dashboard
  refetches instead of trusting a page with a hole in it. The backlog is in memory, like the hub, so
  one server instance is assumed.
