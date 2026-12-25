# Capuchoo mobile (next)

The Capuchoo phone app, rewritten: Material 3 Expressive behaviour in the CapuBridge "Bench"
identity. Plan, decisions and phases: [docs/MOBILE-NEXT.md](../../docs/MOBILE-NEXT.md). Generated
from `@cavulsqa/template-m3e-app`; Framework7 runs underneath as the navigation engine only.

**SQLite is what screens read.** The Capuchoo server syncs _into_ SQLite; no screen renders a
response straight from the network, so a screen works the same offline and online.

## Stack

Vue 3.5 `<script setup lang="ts">` · `@cavulsqa/m3e-vue` components on `@cavulsqa/m3e` tokens ·
Framework7 9 core (router, views, pages - nothing visual) · Capacitor 8 (Android first) · Kysely
over SQLite in an OPFS worker · vue-i18n · Tailwind 4 mapped to M3 tokens · IBM Plex Sans and Mono ·
Material Symbols · `@capuchoo/core` for roles and contracts · Vite+ (`vp`).

| Package                  | What it gives you                                                    |
| ------------------------ | -------------------------------------------------------------------- |
| `@cavulsqa/m3e`          | 2025-spec colour, the 35 shapes, springs, wavy progress, every token |
| `@cavulsqa/m3e-vue`      | The `M3*` components, overlay services, theme application            |
| `@cavulsqa/mobile-db`    | The OPFS worker dialect, migrations, transaction-aware writes        |
| `@cavulsqa/reactive-db`  | Change bus, result cache, visibility gate, query metrics             |
| `@cavulsqa/reactive-vue` | `useReactiveQuery` and the Framework7 page-visibility adapter        |

Do not vendor or fork them. If one is wrong, fix it there and bump the version.

## Layout

```
src/
├── app/            tabs.ts (app sections, each with the weakest role offered it), theme.config.ts
│                   (Bench seed, monochrome variant, signal colours, typefaces)
├── shell/          the drawer (account and organization, downloads, settings), the app switcher
├── router/         index.ts aggregates module routes; global/ holds the catch-all
├── domains/        <domain>/<domain>.repository.ts — SQL, no Vue
├── modules/        overview, builds, channels, sessions, errors (bottom bar); accounts, downloads,
│                   inbox, settings (pushed from the drawer or the bell)
├── shared/         access/ (role override), workspace/ (the app in context), components,
│                   composables (navigation, theme), database/, utils/
├── plugins/        framework7 (engine), m3e (services + haptics), capacitor/, i18n, sqlite
├── assets/css/     app.css (layers), theme/ (tailwind roles, brand: bevel, mono), layout/
└── locales/        en.json, fr.json, ar.json
```

A module owns its routes, views, components and composables and never imports another module. A
`domain` owns SQL and nothing else. `shared` is for what two modules both use today.

## Brand

Colour carries meaning only. The palette is `monochrome` from one neutral seed (ink primary, neutral
surfaces); the signal groups `live`, `rec`, `select`, `mark`, `success`, `warning` are M3 custom
colours (`bg-live-container text-on-live-container`, ...). Depth is the Bench bevel (`bevel`,
`bevel-strong`, `cut` utilities) on top of the tonal container ladder; identifiers and versions use
`mono`. The palette is not a user setting - only mode, contrast and motion are.

## Navigation

The app in context is chosen from its face beside the menu button of every section root
(`AppSwitcherButton`, `useAppSwitcher()`), which opens a grid in a sheet from the top; choosing
keeps the section. The drawer (`useDrawer()`) holds the account and what is not about an app; the
bottom bar holds the sections of the app in context, filtered by `useAccess()`; the bell on every
root opens the inbox. A local role override is a free switch: every bar shows `RoleMarker` while it
holds, and a server refusal must be rendered as the role it is, never as a generic failure.

## Talking to a server

`shared/api/` is the only code that calls a server: the WebView's own `fetch`, a Bearer token, no
cookies (`credentials: "omit"`), a deadline on every call, and an `ApiError` for every failure
(status 0 for no answer, `kind` saying whether it timed out). The server answers CORS for any origin
without credentials, which is what lets the phone use `fetch` instead of native HTTP. A call takes
`{ ...credentials, signal }` so the caller can abandon it.

TanStack Query (`shared/query/queryClient.ts`) decides _when_ calls run - one per key at a time,
again when stale on return to the foreground or the network, retried only for a failure that could
go the other way. A query fetches and writes SQLite; what it holds is when it last succeeded.

- The four background syncs (`shared/sync/`: account, app, insights, inbox) are `createSyncQuery`
  definitions. The shell `provide`s each handler as the query function for its key prefix and drives
  it; a module only watches (`appSync.use(...)`) or runs one (`appSync.run(...)`).
- A screen's own fetch into SQLite is `useServerFetch({ key, run })`: it runs on open when stale,
  never for a page Framework7 keeps out of view, and can poll (`pollEvery`).
- A write is `useMutation`, which writes the server's answer through `rdb` and invalidates the sync
  it affects.
- A playback pipeline, a live ticket or a one-off download stays an ordinary awaited call over the
  same transport: there is nothing to schedule.

## Skills and rules

| Skill                 | Reach for it when                                                      |
| --------------------- | ---------------------------------------------------------------------- |
| `m3-expressive`       | Any screen, component, layout, motion, colour or icon work             |
| `reactive-data`       | Any query, mutation, repository, migration, or a screen not refreshing |
| `module-architecture` | Adding a feature, or deciding where a file belongs                     |

Rules in `.claude/rules/`. The short version, each earned by a real bug:

- **Everything visible is an `M3*` component; Framework7 is the engine.** Five `F7*` components
  resolve (app, views, view, page, page content). See `.claude/rules/m3e-ui.md`.
- **Every routed screen is an `AppPage`.** Pushed pages pass `back`; that also hides the bar.
- **Tokens only.** Roles, the shape scale, `type-*` styles; Tailwind's own palette does not exist
  here. Hex values live in `src/app/theme.config.ts`.
- **Overlays go through the M3 services** (`useSnackbar`, `useDialog`, `useActionSheet`,
  `M3BottomSheet`, `M3Menu`) so Android back closes the top one first.
- **Icons are `<i-ms-*-rounded />` SVGs**; a wrong name fails the build, which is the point.
- **A reactive query's `tables` must list exactly what its function reads.** Under-list and the
  screen goes stale with no error. See `.claude/rules/data-fetching.md`.
- **Every write goes through `rdb`**, never `getDatabase().db`.
- **`queryKey` is an identity built from arguments**, not a label: `["demo:order", orderId]`.
- **An inserted id comes from `insertId`, never `.returning(...)`.** See
  `.claude/rules/database.md`.
- **Money is integer cents.**
- **`f7route` and `f7router` are props**, not imports.
- **A route loads its component through `lazyRoute`**, never a bare `import().then(resolve)`.
- **In locale files, `@` and `|` are message syntax.** A literal `@` must be `{'@'}`.
- **No comments that narrate.** A comment explains a non-obvious _why_.

## Verification

```bash
vp check          # format, lint, type-check
vp test           # repository, migration and navigation tests
pnpm type-check   # vue-tsc, the gate for anything touching .vue
```

`components.d.ts` and `auto-imports.d.ts` are generated by the dev server and the build; they are
committed so `vue-tsc` works on a fresh clone.

**Type-checking is not verification for UI.** If you changed something visual, check light and dark,
a 360dp width and reduced motion, and say plainly whether you have seen it run on a device.

## What not to do

- Do not add a state library. TanStack Query is the one data-fetching library, and it only
  _schedules_ server calls (see "Talking to a server"); never render a query's answer where a SQLite
  read belongs.
- Do not assume the toolchain. Capacitor 8 compiles against **JDK 21**.
- Do not build for the web. `vp dev` in a browser is for inspection; the target is a device.
