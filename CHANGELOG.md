# Changelog

What changes for an app that uses Capuchoo. Each entry starts with what can break, then what is new,
then what to do. Package versions are independent, so each entry names them.

## 2026-12-26 - CLI 0.18.0, updater 0.15.1, core 0.13.2

The recorder stays at 0.1.2 and works with this updater. Nothing was removed: no command, flag or
export. What can break is a script or a pipeline that relied on the behaviour below.

### Breaking changes

**CLI 0.18.0**

- **A dry run leaves the project as it was.** `--dry-run` used to leave the new version in
  `package.json`, `version-code.json` and the native project. They are now put back when it ends,
  whether it worked or not. A script that read the version from `package.json` after a dry run has
  to read it from the `--json` output.
- **A dry run's bundle is no longer in the project.** It is packaged in the system's temporary
  directory. A CI step that uploads `capuchoo-bundle-*.zip` after a dry run has to use
  `artifact.path` from the `--json` output.
- **An OTA deploy no longer redraws the launcher icons** or touches `AndroidManifest.xml`. Icons
  only ship inside a native build. If you relied on `deploy ota` to refresh the icons in your
  repository, run `deploy native`, or `capacitor-assets` yourself.
- **An interrupted deploy publishes nothing.** Ctrl+C or a cancelled CI job used to be able to
  finish the upload. It now stops, exits 130 or 143, and the run reads as cancelled.
- **A deploy may set the app's icon in Capuchoo.** It does when the app has none, or on `prod` over
  an icon a deploy set before. It never replaces one chosen in the dashboard, needs the admin role,
  and never fails a deploy.

**Updater 0.15.1**

- **Android phones send one more field with each update check**, `stableKey`: a SHA-256 of the
  phone's `ANDROID_ID` and the app's bundle id. The id itself never leaves the phone, two apps
  cannot be matched through it, and emulators send nothing. It needs `@capacitor/device`; without it
  nothing changes. Check whether your privacy notice or store data form has to mention it.

**Core 0.13.2**

- `canPoint` can refuse for three more reasons: `before-shared-numbers`, `signed-differently` and
  `never-served-here`. A TypeScript `switch` that lists every reason needs them.

**Server** (for those who host it)

- Migrations `0009` to `0015` run when the server starts. They only add. To go back to an older
  version afterwards, start it with `MIGRATE_ON_BOOT=false`.
- Running a pipeline again now needs the role its channel needs: re-running a production build takes
  the production role.

### Added

- **One build for every channel.** For an app whose flavours are the same program (same id, API and
  keys), an admin can turn it on in the app's settings. A build tested on `dev` then reaches
  `staging` and `prod` by moving a pointer: nothing is rebuilt. Off by default, and nothing changes
  while it is off.
- **`capuchoo channel promote <channel>`** moves what a channel serves to the next one. `--to`,
  `--only ota|native`, `--dry-run` and `--json` are supported; production asks for its name.
- **Plain version names** with that setting on: `-v auto` gives `1.5.1`, `1.5.2` on every channel
  instead of `1.5.1-dev.3`, because a promoted build keeps its name. With it off, `auto` is as
  before.
- **`getServedChannel()`** in the updater: the channel the server says this phone is on, remembered
  across launches. It differs from `getChannel()` once a build was promoted or a phone was moved.
- **One phone stays one device** when the app is reinstalled, and is shown by its model's name.
- **`capuchoo app icon`** sets the app's icon on purpose, from a flavour or a file.
- **Typed remote settings**, read by apps from `GET /api/settings` without a release.
- **Download links** that let anyone install an Android build, for 1 to 90 days.
- **The MCP server does what the dashboard does**: 48 tools, with a preview and a confirmation for
  anything that reaches phones, publishes or deletes. Members, keys, secrets and deleting an app
  stay in the dashboard.

### Fixed

- A finished run no longer shows a deploy step still running, including runs that are already
  stored.
- Jobs of a reusable GitHub workflow are matched to their place in the run.

### How to upgrade

1. Install `@capuchoo/cli@^0.18.0` and `@capuchoo/updater@^0.15.1`. The CLI needs Node 22.12 or
   newer. Below 1.0.0 a caret stays within the minor, so a range such as `^0.16.5` does not reach
   0.18.0: change it by hand.
2. Search your CI for a step that runs after `--dry-run`, and check it against the first two
   breaking changes.
3. The updater's change is JavaScript only: it can go out in an OTA bundle, without a native
   release.
4. If the app reads remote settings or a feature flag by channel, use `getServedChannel()`.

To turn on one build for every channel, do all of this **before** the switch:

1. Every flavour uses the same bundle id, API address and keys. Anything that must differ on `prod`
   has to come from remote settings, not from the build.
2. Phones have the new updater, and remote settings are read for `getServedChannel()`.
3. Native builds for `dev` are release builds signed with production's certificate. Debug and
   unsigned builds are refused once it is on.
4. CI publishes to `dev` only, and `staging` and `prod` are reached by promoting.
5. Turn it on in the app's settings, publish one new native build, then promote it. Older builds
   cannot be promoted, because each flavour counted its own numbers.

### Coming from CLI 0.16

0.17.0 moved to oclif 5 for two security advisories. No command or flag changed.
