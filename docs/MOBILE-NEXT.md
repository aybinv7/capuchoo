# Capuchoo mobile, rewritten (`apps/mobile-next`)

Status: **Phases 0-1 on a device, Phases 2-7 in code, the old app removed.** Installed on a Xiaomi
(debug builds are `com.ayb.capuchoo.next`, "Capuchoo Next"), live-reloading; the shell, sign-in
screen and bottom bar have been seen there, signing in against a real server has worked, and the
Builds, Channels, Downloads, inbox, Overview, Errors and Sessions screens - replay included - have
not yet been seen with real data. Push waits on a Firebase project:
`android/app/google-services.json` (gitignored) and the server's `FCM_SERVICE_ACCOUNT`. This records
the decisions and the plan the rewrite follows.

## Decisions

| Topic         | Decision                                                                                                                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Base          | `@cavulsqa/template-m3e-app`: `@cavulsqa/m3e-vue` components on `@cavulsqa/m3e` tokens. Framework7 core for routing and views only, nothing visual. SQLite over OPFS, Kysely, `@cavulsqa/reactive-*`.              |
| Brand         | M3 Expressive _behaviour_ (springs, shape morph, flexible navigation, wavy progress) with the CapuBridge **Bench** _identity_ (ink neutrals, signal colours, IBM Plex, bevel depth). Not wallpaper dynamic colour. |
| Location      | New app in `apps/mobile-next`, same `applicationId` (`com.ayb.capuchoo`) and signing key, so it upgrades the old app in place. `apps/mobile` is deleted once the new one reaches parity.                           |
| Role switcher | **Free switch**, local only, in Settings → Advanced. Any role can be picked; the server still enforces the real role.                                                                                              |
| Notifications | Inbox behind a bell in the top bar, plus **real FCM push**. Requires server work (below).                                                                                                                          |

## What is wrong with the current app, concretely

1. **Download is welded to install.** `useInstaller.install()` asks for a link, streams the APK into
   `getCacheDir()/capuchoo-downloads`, and installs it in one function. Nothing remembers the file,
   so the conflict path (uninstall the old build first) and any retry download it again. The cache
   directory is also evictable by Android at any time.
2. **One scrolling page per app.** Phone card, channels, builds, recent activity are stacked in
   `AppDetailView.vue`; the builds list is not grouped by flavour, and reaching anything means
   scrolling past everything above it.
3. **Notifications are a bottom tab.** Activity occupies a primary destination while being a
   secondary, interrupt-driven concern.
4. **One server, one org, per sign-in.** Changing org or server means signing out and retyping the
   endpoint, although the server already returns every org in `GET /auth/me`.
5. **None of the observability features exist on mobile:** stats, errors, sessions, replay, problem
   reports, live watch, assist.

## Server facts the client must respect

- Management routes answer **CORS for any origin, without credentials**, so the app calls them with
  the WebView's `fetch` and a Bearer token (`shared/api/transport.ts`). A server older than that
  change refuses the preflight, which the phone can only report as unreachable.
- A session token belongs to a user **on one server**, not to an org. Switching org needs no
  re-authentication; switching server needs that server's own token.
- Download links are HMAC-signed, expire after `ARTEFACT_URL_TTL` (1 h), answer **410
  `link_expired`** when stale, and support `Range`. Each native build exposes `sha256`,
  `size_bytes`, `signing_cert_sha256`, `version_code`, `flavour`.
- Live updates: `GET /apps/:id/poll?after=&wait=` (honour `reset: true` with a full refetch) or a
  fetch-based SSE reader. `EventSource` cannot send a Bearer header.
- Recording segments are **gzip NDJSON** `{k, t, d}` lines; replay assets need `style-src blob:` in
  the WebView CSP. Problem reports are sessions with `start = shake | manual` and a `note`.
- Live watch: `POST /devices/:id/watch` then WebSocket `/api/live/ws`. Assist (remote control):
  `POST /devices/:id/assist` then `/api/assist/ws`; the device user must accept twice.
- Prod delivery needs the app's `prod_role`, not a fixed `admin` (`docs/SERVER.md` is stale there).
- Device attributes are often personal data (Law 18-07): show them only where needed.

## Architecture

```
apps/mobile-next/src/
├── app/                 shell, navigation definitions as data
├── modules/
│   ├── accounts/        servers, sign-in, account + org switcher, role override
│   ├── home/            cross-app attention feed
│   ├── apps/            app list, app scope shell
│   ├── builds/          builds by flavour, build detail
│   ├── channels/        channel detail, deliver / rollback / pause, history, rollout
│   ├── downloads/       download library, storage policy
│   ├── install/         install pipeline over a downloaded file
│   ├── sessions/        recordings, problem reports, replay player
│   ├── errors/          issues, status workflow
│   ├── stats/           app and recording stats
│   ├── live/            watch and assist
│   ├── inbox/           notifications inbox, FCM registration
│   └── settings/        appearance, notifications, advanced (role override, diagnostics)
├── domains/             <domain>.repository.ts, SQL only
├── shared/              api, session vault, access, database, native bridge, brand
└── locales/             en, fr
```

Modules import from `shared` and `domains` only, never from each other.

### Accounts and orgs

- A **vault** in secure storage holds one entry per server:
  `{ id, endpoint, token, expiresAt, user }`. Adding a server is a sign-in; it never replaces
  another entry.
- The **active context** is `(accountId, organizationId)`, stored in Preferences. Switching org is a
  local filter over `/auth/me`; switching account swaps the token used by the HTTP layer.
- SQLite rows carry `account_id`, so switching never shows another server's data and never needs a
  wipe. Signing out of one server deletes only its rows.

### Role override (free switch)

- `effectiveRole = override ?? serverRole` drives what the UI offers.
- Because the switch can go above the real role, the shell shows a persistent **"Viewing as …"**
  marker while an override is active, and a 403 is rendered as "your real role on this app is X",
  never as a generic failure. Without both, a free switch makes the app look broken.
- The override is per account, optionally per app, and is the seam for server-managed roles later.

### Downloads, separated from install

- Files live in `getExternalFilesDir()/apks/<sha256>.apk` (app-private, not evictable cache),
  written through `<sha256>.apk.part` with `Range` resume.
- A `download` table records
  `native_id, account_id, sha256, path, bytes, status, downloaded_at, last_installed_at`. `status`:
  `queued | downloading | paused | verifying | ready | failed`.
- A 410 during download re-requests the link and resumes from the `.part` offset.
- **Install takes a `ready` file only.** It re-hashes before handing it to `PackageInstaller`,
  checks package name, version code and signing certificate, and on a conflict uninstalls and
  installs **from the same file**. No path in install touches the network.
- The library screen shows every file with its app, flavour and size, total storage, delete, and a
  keep-last-N-per-app policy.

### Notifications

- **Inbox:** events from the poll and from FCM land in an `inbox` table; the bell shows the unread
  count; tapping an item deep-links to the build, channel, error or session.
- **FCM, server side (new work in `services/server`):** a `push_tokens` table,
  `POST/DELETE /me/push-tokens`, a fan-out from `services/event-hub.ts` filtered by the recipient's
  app access and preferences, and per-user notification preferences. Needs a Firebase project; its
  service account is a secret, injected at deploy time, never committed.
- **FCM, client side:** `@capacitor/push-notifications`, token registered per account, channels per
  category (builds, deliveries, errors, reports, live).

### Sessions and replay

- Port `ReplayPlayer.vue` and `replaySeek.ts` from CapuBridge (rrweb `Replayer`), not its desktop
  shell. Segments are fetched natively and inflated with `DecompressionStream`.
- Mobile player: full-width replay, a scrubber with error and step markers, bottom sheets for
  console, network and steps.
- Problem reports are a filtered view of sessions (`start = shake | manual`) with the note first.

**Whose session it is.** An app attaches who is signed in with `setDeviceAttributes`, under keys of
its own choosing; `shared/utils/device/deviceOwner.ts` finds the name and email among them. The
person heads a session's row, the line under the replay and its details, and a device's row and
page. The server returns `attributes` on a session from the phone's row, so it is **who is on the
phone now**, not who was when it was recorded: a phone handed over names its new holder, and one
signed out names nobody. A server from before that field is asked for its devices after each insight
sync, and the lists join them. The person is never put in the text shared to another app.

**The overview opens what it counts.** Active today, a version of the fleet and an install outcome
open the devices and the update activity already narrowed (`/devices/?active=1`, `?version=`,
`?channel=`, `/devices/activity/?show=failed`); sessions, sessions with errors and a version of
sessions ask the Sessions section through `sessionFilter`. Each filter is asked of the server as
well as of the phone's rows, and `saveDevices` / `saveActivity` replace only what such a page
answers for, so a narrowed fetch never empties the full list.

### Live and assist

- Watch: viewer WebSocket, rendered through the same replay surface in live mode.
- Assist: the same surface, with taps and scrolls mapped back to device coordinates; gated by role.

As built in Phase 6: the dashboard's live and assist engine moved into `@capuchoo/replay` too, with
its server calls passed in and its wording returned as codes, so each app says it in its own
language. A session's page opens Live (viewer) and Assist (tester); a developer puts the device live
for 5 to 60 minutes from the Live page, and the socket opens only while it is. Live borrows the
opened session's stylesheets and fonts, because watching has no asset list of its own. On the phone
a finger points until control is granted; with control a quick touch is a tap and a drag scrolls.
Leaving the Assist page ends the session.

### Dogfooding

The Capuchoo app ships through Capuchoo: `@capuchoo/updater` for its own updates and
`@capuchoo/recorder` for its own sessions, so "report a problem" works inside Capuchoo itself.

As built in Phase 7, and on for the dev flavour since 0.2.0:

- **Off until configured.** `VITE_UPDATE_API_URL` and `VITE_UPDATE_CHANNEL` in a flavour's
  `build/<env>/.env.<env>` turn it on; with either missing, `capacitor.config.ts` switches the Capgo
  plugin off explicitly (`autoUpdate: false`, empty URLs) - its defaults would otherwise check and
  report to `plugin.capgo.app` - and neither the updater nor the recorder is loaded.
- **One sheet updates it** (`shell/components/update/UpdateSheet.vue`): what the version is, what is
  new, how far the download is and the one thing to do next. A required update opens it, one found
  by hand opens it, and one found in the background is announced with a snackbar that opens it.
- **Settings > About** checks by hand and shows the channel the server last answered for, the
  version running and the installed build under it. `shared/updates/selfUpdate.ts` holds that
  status; only the shell knows the updater.
- **An optional build no newer than the web version running is not offered** (`offerOf`). The server
  offers any build above the installed one, but after a few bundles that build holds older web code,
  and installing it would take the app back. A required one always shows.
- **Web bundles** come through the updater, whose plugin usually has them already, and end in a
  restart. The plugin has no way to pause a download and shows no notification.
- **Native versions** are a row of the ordinary download queue, named `capuchoo:<build number>`
  (`shared/downloads/selfArtefact.ts`), so they get its notification, Pause, Resume and installer,
  and survive the app being closed. Their link comes from the updater, freshly asked for and with
  its signature proven, so no account has to list Capuchoo among its apps. The library leaves them
  out and the shell deletes them once installed or replaced. The updater's four native-path plugins
  are not installed.
- **The recorder** records nothing until that server's rules ask. One phone holds several servers'
  and organizations' data while recordings go to one server, so the database is never recorded,
  every input is masked, and `/api/auth/*` is skipped. It loads lazily, and `notifyAppReady()` stays
  first in `main.ts`.
- **To ship a version:** `vp run libs` (Capacitor loads the updater's built config helper) and
  `vp run -t @capuchoo/cli#build`, then in `apps/mobile-next`
  `node ../../packages/cli/bin/run.js deploy native -c dev -v minor --type release --skip-assets`.
  One build serves every channel, so `dev` takes release-signed builds only, as `prod` does.
- **The signing key** is made once, by the person who will keep it:
  `powershell -ExecutionPolicy Bypass -File tooling/signing/create-release-key.ps1`. It asks for a
  password, puts the key in `~/keystores` and writes four `CAPUCHOO_KEY*` settings to
  `android/local.properties`, which git ignores; the same names in the environment win over the
  file. Without them a release build comes out unsigned and the CLI refuses to publish it. Back up
  the key and its password: Android only updates an app with the key it was installed with.
- **The first release-signed version** follows debug-signed ones, so it needs `--allow-cert-change`
  once. Phones holding the debug build install it as a second app.
- **The flavour files are not committed here**, unlike the other apps': they name the server, and
  this repository is public. `capuchoo init` writes them again on another machine.
- **A debug build is `com.ayb.capuchoo.next`**, registered on the app for the dev flavour, so it
  lives next to `com.ayb.capuchoo` on one phone. `VITE_APP_ID` stays `com.ayb.capuchoo`: Gradle adds
  the suffix.

## Swap checklist

Parity audit of `apps/mobile` against `apps/mobile-next` (by code, 2026-12-18). The old app's source
is in git history: `git show 749e88b:apps/mobile/<path>`.

| Old screen                       | In the new app                                               |
| -------------------------------- | ------------------------------------------------------------ |
| Sign in                          | Accounts → sign in, several servers at once                  |
| Apps, app detail                 | Drawer app list, Overview, Builds by flavour, Channel pages  |
| Build (download and install)     | Build detail, Downloads library, install separate            |
| Activity (local notifications)   | Inbox and FCM push; the old feed only ran while app was open |
| Profile: organizations, sign out | Drawer account card, Accounts                                |
| Profile: appearance              | Settings (mode, contrast, motion)                            |
| Profile: notification settings   | Inbox → preferences, per kind                                |
| Profile: colour themes           | Dropped on purpose: the Bench palette is not a user setting  |
| Profile: instance admin marker   | Not carried over                                             |
| Welcome                          | Not carried over: the first screen is sign-in                |

`apps/mobile` was removed on 2026-12-18, on request, ahead of the first two checks below - so they
are now what stands between this app and the phones that run the old one:

1. **Open.** Every screen of Phases 2-7 seen on a device against a real server.
2. **Open.** A release build is `com.ayb.capuchoo`, the old app's own name, signed with a key made
   for this app. The old app never had a release `signingConfig`, so its installs carry a debug key,
   and Android refuses an update signed by another: a phone that still has it uninstalls it first.
3. Nothing migrates from the old app's storage: people sign in again once.
4. **Done.** `apps/mobile` removed, with its mentions in the READMEs and `docs/MONOREPO.md`; no
   workspace script or CI job referred to it.

## Logo

The old app's mark - a C that turns into an update arrow around a dot, orange on cream - redrawn
rather than replaced: one stroke weight, round terminals, a softened arrowhead the top arm bends
into, and Bench paper (`#F3EEE3`) and ink (`#1D1B17`) in place of the cream and the near-black. The
light splash is ink on paper, the dark splash paper on ink.

It is code, not a drawing: `tooling/brand/mark.ts` holds the geometry, `variants.ts` the canvases
@capacitor/assets reads (`icon-only`, `icon-foreground`, `icon-background`, `splash`,
`splash-dark`), and `pnpm run brand` writes them as SVG into `build/{dev,staging,prod}/assets` - the
directory the Capuchoo CLI's build step already runs `capacitor-assets generate` on. The generated
Android resources are committed too, so a build without the CLI still has the icon.

## Navigation (draft)

Inspired by the Claude mobile app: a drawer for context, a top bar for where you are, a bottom bar
for what you can do there.

- **Top app bar:** menu button · context title (current app, tap to switch app) · bell with unread
  badge · overflow.
- **Drawer:** account and org switcher at the top (switch in one tap, "Add server"), then pinned and
  recent apps, then Downloads and Settings.
- **Inside an app, bottom bar** (filtered by effective role): Overview · Builds · Channels ·
  Sessions · Errors. Devices, rules, audit and settings sit in the overflow.
- **Builds** are grouped by flavour (dev / staging / prod filter chips) and each build says which
  channels serve it and whether it is downloaded or installed.
- **Channels** each open their own page: current release, rollout, history, deliver / rollback /
  pause. No more scrolling a combined page.

As built in Phase 0: the drawer is an `M3SideSheet` from the start edge (M3 Expressive's modal
navigation rail only lists destinations, and this drawer also holds the account card and the app
list); section roots use the medium flexible bar with the app's name as subtitle; the role marker
sits in every bar while an override holds. Sections per role: viewer - Overview, Builds; tester -
adds Sessions; developer and admin - all five.

The app is chosen from the top bar, not the drawer: beside the menu button every section root shows
the face of the app in context, and tapping it opens a sheet from the top edge with the
organization's apps in a grid - large icon, name, the current one ringed. It takes at most about 70%
of the height, so the page stays in sight behind it, and a search field appears past eight apps;
hanging from the top keeps that field and its results above the keyboard. Choosing an app keeps the
section that is open. The drawer keeps what is not about the app: account and organization at the
top, and servers, downloads and settings as one list on the bottom edge, under the thumb.

A pressable element that is not a library component carries the library's `m3-state` class beside
`v-ripple`: it is what makes the element the ripple's box. Without it the ripple fills the nearest
positioned ancestor - the whole top bar, for the app's face. One a picture fills also takes
`press-over`, which draws the press above the picture. Framework7 gives every `button` a width of
100%, so one laid out in a row needs a width of its own.

Surfaces docked to a screen edge - the bottom bar, that sheet - move on decelerating curves, never a
spatial spring. A spring passes its resting place before settling, which lifts the surface off its
edge and shows a gap.

As built in Phase 1: the bottom bar is Polysig's, ported - icon-only, a sliding indicator pill, and
press-and-slide across it to pick a section, with a lens that lifts the section's name above the
thumb instead of under it. Accounts live in a vault in the Android Keystore; the active account and
organization are local context, so switching never signs out. A server that refuses a token keeps
its rows and asks for a sign-in again.

As built in Phase 2: builds and channels are one module (`releases`), because a build is delivered
to a channel and a channel serves builds. Builds tabs by flavour (only when an app has more than
one), native and OTA sections, each build naming the channels serving it now. Channels group by
environment, prod first; each has its own page with health, adoption, what it serves, pause or
resume, roll back to the previous build, and history on an `M3Timeline`. The phone checks role, the
app's prod role and which builds a channel may serve before it asks the server, so a refusal is
explained rather than returned. One app sync (artefacts + stats) runs when the app in context
changes and on return after thirty seconds; channel history loads when its page opens.

An app that builds once for every channel (`shared_builds_from`, kept on the `app` row) can promote
from the phone: a channel's page, and the page of a build it serves, offer the release channels of
the next environment, by core's `promotionTargets`. The sheet shows each build before and after, can
leave one of two behind, asks for the channel's name when it is production, and moves both pointers
in one call. For such an app every move is judged by core's `canPoint`; where that rests on a build
the phone has not synced, the server answers instead. With the setting off, or a server that does
not send it, Promote is not offered and a channel serves its own flavour only.

A confirmation says who is reached: nobody while the channel is paused, and, when a native build is
rolled back, not the phones that already have the newer one, since Android never installs a lower
build number.

While the app is on screen it also follows the app in context live (`useLiveFeedHandler`): a long
poll that the server answers the moment a CI run or deploy starts, moves or ends, a channel changes,
or a notification arrives, after which the matching sync runs. Several events at once become one or
two syncs. The feed stops in the background and offline, resumes from the last event seen, and a
server without it leaves the app on the syncs above. A run appears only for an app whose repository
is linked, because that is how the server hears of it; the Runs tab counts the ones under way.

As built in Phase 3: the `CapuchooDevice` plugin (ported from `apps/mobile`, now a persistent
library in `getExternalFilesDir("apks")`) streams an APK into `<key>.apk.part` while hashing,
resumes an interrupted one with a Range request after re-hashing the bytes on disk, and asks for a
fresh link once when the old one expires. A `download` row is what screens read; downloads running
when the app died come back paused. Install only ever reads a finished, verified file, so a refused
install never costs a second download. A build signed by another key, or a newer build already
installed, is named as such with "uninstall first" before Android's vaguer refusal.

As built in Phase 4: the server writes an inbox row per person per event and pushes through FCM's
HTTP v1 API; the phone syncs the latest hundred rows into `notification`, which the bell's badge and
the inbox read. Text is rebuilt on the phone from the payload, in the reader's language - the inbox
from locale keys, a system notification from Android string resources named by the push. A tap
switches to the account and organization that own the app before navigating, because which sections
exist depends on the role there. Push permission is asked from the inbox, never at launch, and a
build without `google-services.json` is detected natively before `register()`, which would otherwise
crash the app.

As built in Phase 5: the replay is the dashboard's, not CapuBridge's - CapuBridge plays its own
`.capu` files, the dashboard plays this server's segments - extracted into `@capuchoo/replay` so the
two apps run one engine. The phone fetches a recording's assets and segments with `fetch` and the
Bearer header (the replay frame cannot send it), hands assets to the frame as blob URLs, and
inflates a segment itself when the transport did not. Stats, grouped errors, the latest hundred
sessions and the latest fifty reports sync per app into SQLite; an error's sessions sync when its
page opens; segments are never stored. A report is a session with a note. An error's session opens
three seconds before the error.

As built for sharing: one Share sheet, owned by the shell, opened with `appShare.open()` from the
overview, App settings, a build and the download library. It offers what each channel serves,
production first, or the one build it was opened from, and sends either a link
([SERVER.md](./SERVER.md#share-links)) or the APK. A link that already leads to the same thing is
offered again instead of making a second one. The APK goes to Android's share sheet as a content URI
from the download library, so it is never copied; one that is not on the phone is downloaded there
first, and is only shared if the sheet is still open on it. App settings → Share links lists the
links that still work and turns them off. The file name people see and the share itself need the
native half of `CapuchooDevice`: an older native build says to update instead.

As built for remote config: App settings → Remote config lists the app's typed settings, each with a
page of its own for what every channel is served and who changed it. Every rule - whether a value
fits, who is served what, which words production asks for - is `@capuchoo/core`'s; the phone only
puts it in the reader's language. A value is changed in one sheet that shows each channel before and
after. A switch in the list opens that sheet already flipped, so nothing moves before it is saved.
When the server answers that somebody changed the setting first, the rows are read again under what
the person typed; an edited definition sends only the fields that were edited. Settings and their
history are in SQLite (`app_setting`, `setting_change`), so both open offline. Entries without a
type are only counted here, and get one on the dashboard.

A table with an `account_id` has to be named in both lists in `accounts.repository.ts`: signing out
deletes from those, not through foreign keys.

Icons are Material Symbols Rounded, not CapuBridge's Lucide: they are the M3 set the components are
drawn around, they have outlined and filled pairs for the selected state, and the build fails on a
wrong name.

## Phases

| #   | Phase                      | Done when                                                                       |
| --- | -------------------------- | ------------------------------------------------------------------------------- |
| 0   | Foundation (done)          | m3e-app generated, Bench tokens light + dark, fonts, shell, navigation skeleton |
| 1   | Accounts, orgs (done)      | Two servers and several orgs switch without sign-out; override with marker      |
| 2   | Builds, channels (in code) | App scope navigation; builds by flavour; deliver / rollback / pause             |
| 3   | Downloads (in code)        | Library persists files; install and conflict reinstall never re-download        |
| 4   | Inbox + FCM (in code)      | Server push endpoints and fan-out; system notifications deep-link               |
| 5   | Stats, errors (in code)    | Replay plays a real session on a phone; reports listed with notes               |
| 6   | Live, assist (in code)     | Watch a live device; assist with consent                                        |
| 7   | Dogfooding (in code)       | Capuchoo updates and records itself                                             |
| 8   | Swap (in progress)         | Parity confirmed on a device; `apps/mobile` removed                             |

Each phase is verified on an Android device before the next starts.
