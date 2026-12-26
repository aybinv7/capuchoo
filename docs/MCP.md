# MCP

The server speaks the [Model Context Protocol](https://modelcontextprotocol.io) at `/api/mcp`, so an
AI agent (Claude Code, Claude Desktop, Cursor, any MCP client) can work with Capuchoo directly: read
apps, channels, releases, builds, devices, recorded sessions and errors, follow a crash from its
replay to the source line that threw, and move channels after a person confirms.

The dashboard proxies `/api`, so the endpoint is `https://<dashboard>/api/mcp`, or
`https://<server>/api/mcp` directly. The dashboard's **API keys** page shows the exact setup for
each client.

## Connecting

Every call carries an API key as `Authorization: Bearer cap_...` (or `x-api-key`). Dashboard
sessions are refused: a browser cookie never reaches the endpoint.

Claude (claude.ai and the desktop app): Settings, Connectors, **Add custom connector**. Paste the
endpoint, choose **No sign-in** (not "Sign in now", which Claude preselects because the `401`
carries a Bearer challenge, but there is no OAuth yet), and add the request header
`Authorization: Bearer cap_...`.

Claude Code:

```sh
claude mcp add --transport http capuchoo https://<dashboard>/api/mcp --header "Authorization: Bearer cap_..."
```

Cursor (`~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "capuchoo": {
      "url": "https://<dashboard>/api/mcp",
      "headers": { "Authorization": "Bearer cap_..." }
    }
  }
}
```

A client without custom headers goes through `mcp-remote` until OAuth lands:

```json
{
  "mcpServers": {
    "capuchoo": {
      "command": "npx",
      "args": [
        "mcp-remote",
        "https://<dashboard>/api/mcp",
        "--header",
        "Authorization:${CAPUCHOO_AUTH}"
      ],
      "env": { "CAPUCHOO_AUTH": "Bearer cap_..." }
    }
  }
}
```

**Pick the key for the job.** The key's app restriction and role cap apply to every tool, exactly as
in the dashboard. A key capped at `viewer` gives an agent that can only read; limit it to one app if
it only needs one. A `developer` key can also deliver, roll back, pause, start pipelines, share
builds, move phones between channels and change what devices record. An `admin` key can also change
the app's settings and its channels, and delete releases. Production moves still need the app's
production role.

## Tools

| Tool                                                     | What it does                                                                                                                                                  | Role                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `list_apps`                                              | The apps the key reaches, with its role on each                                                                                                               | —                                  |
| `app_overview`                                           | Delivery and session health, each channel's release, and what needs attention first                                                                           | viewer                             |
| `app_configuration`                                      | How an app is set up: one build for every channel or not, application ids, signing, repository, every channel's switches                                      | viewer                             |
| `channel_details`                                        | What a channel serves, who it serves, its rollout (version mix, devices behind) and history                                                                   | viewer                             |
| `list_releases`                                          | Web bundles and native builds, with the channels serving each                                                                                                 | viewer                             |
| `list_builds`, `build_details`                           | CLI and CI runs; for a failed job, the end of the failing step's log                                                                                          | viewer                             |
| `job_log`                                                | Any finished job's log: all of it, one step, or the lines that contain something                                                                              | viewer                             |
| `find_devices`, `device_details`                         | Devices by search and filters; one device with its updates and sessions                                                                                       | viewer                             |
| `list_sessions`                                          | Recorded sessions by device, version, errors, what started them                                                                                               | viewer                             |
| `session_timeline`                                       | One session as a timeline: taps, typing, routes, requests, database writes, errors with stacks mapped to source (`logged_at` for an error logged without one) | viewer                             |
| `list_errors`, `error_details`                           | Grouped errors; one with its sessions and source-mapped stack, or `logged_at`: the app code that logged it                                                    | viewer                             |
| `app_stats`                                              | Daily update and session numbers, error rate by version                                                                                                       | viewer                             |
| `list_settings`                                          | The app's remote settings, or one with who changed it                                                                                                         | viewer                             |
| `list_recording_rules`                                   | What the app, its channels and its devices record                                                                                                             | viewer                             |
| `list_refs`                                              | The branches and tags a pipeline can run on                                                                                                                   | developer                          |
| `list_share_links`                                       | The public download links that still open                                                                                                                     | developer                          |
| `audit_log`                                              | Who changed what                                                                                                                                              | admin                              |
| `set_error_status`                                       | Resolve or reopen an error                                                                                                                                    | developer                          |
| `set_recording_rule`, `delete_recording_rule`            | What the app, a channel or a device records                                                                                                                   | developer                          |
| `go_live`                                                | Stream one device for a few minutes                                                                                                                           | developer                          |
| `cancel_pipeline`                                        | Stop a run                                                                                                                                                    | developer                          |
| `turn_off_share_link`                                    | End a public download                                                                                                                                         | developer                          |
| `deliver_release`, `rollback_channel` ✱                  | Point a channel at a release                                                                                                                                  | developer, prod role on production |
| `promote_release` ✱                                      | Point the next channel at what one serves, for an app that builds once for every channel                                                                      | developer, prod role on production |
| `pause_channel`, `resume_channel` ✱                      | Stop or restart a channel serving updates                                                                                                                     | developer, prod role on production |
| `start_pipeline`, `rerun_pipeline` ✱                     | Build and publish from GitHub or GitLab; a rehearsal starts at once                                                                                           | developer, prod role on production |
| `edit_release` ✱                                         | Its notes, at once, or whether phones must install it                                                                                                         | developer, prod role on production |
| `assign_device` ✱                                        | Put one phone on a channel, or give it back its own                                                                                                           | developer, prod role on production |
| `create_share_link` ✱                                    | Let anyone download a channel's app or one build                                                                                                              | developer, prod role on production |
| `set_setting` ✱                                          | Change a setting for every channel or for one                                                                                                                 | developer, prod role on production |
| `delete_session` ✱                                       | Delete one recording                                                                                                                                          | developer                          |
| `define_setting`, `delete_setting` ✱                     | Add, edit or delete a setting                                                                                                                                 | admin                              |
| `create_channel`, `add_identifier`                       | Add an empty channel, or an application id                                                                                                                    | admin                              |
| `update_channel`, `delete_channel` ✱                     | A channel's switches and name, or the end of it                                                                                                               | admin                              |
| `update_app` ✱                                           | Its name, at once, or one build for every channel                                                                                                             | admin                              |
| `remove_identifier`, `remove_device`, `delete_release` ✱ | Take one away                                                                                                                                                 | admin                              |

✱ answers with a preview first; see below.

Three prompts start common jobs: `investigate_error`, `release_health` and `device_story`.

## What stays in the dashboard

Accounts, members and roles, API keys, the update signing key, CI connections and secrets, and
deleting an app have no tool, on purpose. An agent that reads untrusted text, such as an error
message or a log, should not hold what would let it in for good or take an app away.

## Moves need a person

Every tool that changes what devices run, publishes, opens a public download or deletes for good
answers twice:

1. Called without `confirmation`, it changes nothing and returns a **preview**: the channel, its
   environment, what it serves now and what it would serve, how many devices it reaches, and a
   **confirmation token**. If the server would refuse the move (another flavour, native gate, a
   client channel taking what its base never served, a downgrade without rollback), it says so
   instead, with the same reason the dashboard gives.
2. Called again with the **same arguments** and the token, it moves the channel. A production
   channel also needs `confirm_channel_name` typed out, as the dashboard asks.

Deleting a channel asks for its name whatever its environment, and deleting a release for its
version in `confirm_version`, as the dashboard does. A pipeline that runs again without a recorded
channel is treated as production: the word to type is `production`.

A setting is changed the same way. Its preview lists every channel whose value would change, from
what to what, with how many devices follow it. `confirm_channel_name` is then the production
channel's name, or `production` when several would change. The token also covers the setting's
revision, so a preview is worth nothing once somebody else has changed the setting.

A promotion is previewed from what the source channel serves at that moment. Its token covers those
exact releases, so if the source has moved on since, it answers with a new preview instead.

The token is an HMAC of the caller, the key, the tool and its exact arguments, valid for 5 minutes:
it cannot be reused for another change, another channel or another person. Replaying it repeats a
move that already happened, which is a no-op; for a pipeline or a download link, which would be made
twice, the token also covers what was there before, so a replay is refused. The tools are annotated
`destructiveHint`, so clients also ask before calling them. The server's instructions tell the model
to show the preview and wait for agreement.

Every write is in the audit log with its key and `via: "mcp"`. The tools and the dashboard's routes
call the same services, so what one refuses the other refuses too.

## What stays private

- Query values in request URLs are hidden (`?token=…`), request and response bodies are never
  returned, and authorization headers were redacted on the phone before they were recorded.
- Typed values in masked fields stay `•••`; database writes are summarised by table and operation,
  without values.
- Storage keys, hashes and signing material never appear in an answer.

## Limits

- Stateless Streamable HTTP with JSON responses: each request gets a fresh server, nothing is kept
  between calls, so it scales and deploys like any other route.
- 120 requests in a burst, then 4 a second, per key; over that, `429` with `Retry-After`.
- Request bodies up to 256 KiB.
- A session timeline decompresses at most 48 MiB, skips the screen events unparsed and returns at
  most 500 items; source maps are cached per app, version and file (12 at a time).
- Any origin may call with a key: hosted agents call from their own origin, and since cookies are
  never accepted a page cannot borrow a dashboard session. Every refused request is logged
  (`mcp request refused`, with method, origin, user agent and whether a credential came, never the
  credential), so a client that cannot connect can be diagnosed from the server logs.

Measured locally against the demo organization, end to end through the SDK client: `tools/list` 13
ms, `app_overview` 51 ms, `error_details` 27 ms, and `session_timeline` 14 ms, which returns about
1.8 KB for a session that ends in an error.

## Next

OAuth 2.1 (authorization server metadata, dynamic client registration, PKCE), so claude.ai web
connectors can sign in without a key. The `401` already carries `WWW-Authenticate: Bearer`.
