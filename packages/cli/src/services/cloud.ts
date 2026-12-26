import type {
  AppIconSource,
  AppRole,
  CloudApp,
  CloudOrganization,
  CloudRelease,
  Environment,
  UserProfile,
} from "@capuchoo/core";
import {
  HttpError,
  del,
  get,
  post,
  put,
  putBytes,
  uploadArtifact,
  type HttpOptions,
  type RawBody,
} from "../utils/http.js";
import type {
  AppArtefacts,
  AppRecord,
  BuildFinish,
  BuildStart,
  BuildStep,
  BuildStepStatus,
  ChannelDetail,
  ChannelRecord,
  PointerMove,
} from "./wire.js";

export type OrgRole = "owner" | "admin" | "member";
export type { AppRole } from "@capuchoo/core";

/** A row of organization_members or app_permissions, joined with its user. */
export interface Membership {
  user_id: string;
  role: string;
  users?: { id: string; email: string; full_name?: string | null } | null;
}

export type AppFlavour = "prod" | "staging" | "dev";

export interface UpdateLogRow {
  action?: string | null;
  new_version?: string | null;
  device_id?: string | null;
  created_at?: string | null;
}

export interface AppIdentifierRow {
  id?: string;
  bundle_id: string;
  platform?: string | null;
  /** null when every flavour ships under this identifier. */
  flavour?: string | null;
  created_at?: string;
}

export interface ApiKeySummary {
  id: string;
  name: string;
  key_prefix?: string;
  app_id?: string | null;
  /** Role ceiling, or null when the key carries the account's own rights. */
  role?: string | null;
  created_at?: string;
  last_used_at?: string | null;
}

/**
 * The Capuchoo API client.
 *
 * Replaces the previous split between `CloudService`, `CloudConfigService`,
 * `ChannelService` and `AuthService`. Those overlapped: two of them fetched
 * channels, `ChannelService` called a `/api/channel` endpoint the backend does
 * not implement and silently returned `["development", "staging", "production"]`
 * on failure - hard-coded names that then failed validation server-side - and
 * `CloudConfigService` cached a `/api/project/config` response nobody read.
 */
export class CloudClient {
  private readonly options: HttpOptions;

  constructor(endpoint: string, apiKey: string, options: { onWaking?: () => void } = {}) {
    // Said once, on stderr, because a ninety-second wait with no output is
    // indistinguishable from a hang - and this host sleeps, so the first call of
    // a session routinely takes that long.
    const onWaking =
      options.onWaking ??
      (() => process.stderr.write("  The backend was asleep - waking it and retrying...\n"));

    this.options = { endpoint, apiKey, onWaking };
  }

  get endpoint(): string {
    return this.options.endpoint;
  }

  /**
   * The signed-in account, or null when the server refuses these credentials.
   *
   * `null` means the server answered and said no. Anything else - a timeout, a
   * 502 from a service waking up, DNS - throws, because it is a failure to *ask*
   * and not an answer.
   *
   * This used to swallow every error into `null`, so `doctor` reported
   * "Credentials rejected - the endpoint did not accept the stored API key" for
   * a backend that was merely asleep. The key was valid; the same command
   * succeeded on the next run. A wrong diagnosis is worse than none, because it
   * sends you looking in the wrong place with confidence.
   */
  async whoami(): Promise<UserProfile | null> {
    try {
      return await get<UserProfile>("/api/auth/me", this.options);
    } catch (error) {
      if (error instanceof HttpError && (error.status === 401 || error.status === 403)) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Exchanges an email and password for a session token.
   *
   * Static because it runs before any credential exists: the whole point is to
   * get one. The server accepts the returned session token as a bearer credential
   * wherever it accepts an API key.
   */
  static async login(
    endpoint: string,
    email: string,
    password: string,
    timeoutMs?: number,
  ): Promise<{ token: string; user: { id: string; email: string } }> {
    const response = await post<{
      token?: string;
      user?: { id?: string; email?: string };
    }>("/api/auth/login", { email, password }, { endpoint, apiKey: "", timeoutMs });

    if (!response.token) throw new Error("The backend accepted the sign-in but returned no token");

    return {
      token: response.token,
      user: { id: response.user?.id ?? "", email: response.user?.email ?? email },
    };
  }

  /**
   * Mints an API key for the signed-in account.
   *
   * A session expires; a key does not, so the CLI stores the key and forgets the
   * token. Unscoped by default - the key acts as the account, and the app roles
   * are what restrict it.
   */
  createApiKey(input: {
    name: string;
    appId?: string | undefined;
    /** Ceiling on what the key may do. Omitted means the account's own rights. */
    role?: AppRole | undefined;
  }): Promise<{ key: string }> {
    return post<{ key: string }>(
      "/api/api-keys",
      {
        name: input.name,
        ...(input.appId ? { app_id: input.appId } : {}),
        ...(input.role ? { role: input.role } : {}),
      },
      this.options,
    );
  }

  organizations(): Promise<CloudOrganization[]> {
    return get<CloudOrganization[]>("/api/organizations", this.options);
  }

  /**
   * Keys belonging to this account. The plain key is never returned again.
   *
   * Unwrapped here: this endpoint answers `{ success, keys }` while the member
   * and permission lists answer bare arrays.
   */
  async apiKeys(): Promise<ApiKeySummary[]> {
    const response = await get<{ keys?: ApiKeySummary[] } | ApiKeySummary[]>(
      "/api/api-keys",
      this.options,
    );

    return Array.isArray(response) ? response : (response.keys ?? []);
  }

  revokeApiKey(id: string): Promise<void> {
    return del(`/api/api-keys/${id}`, this.options);
  }

  orgMembers(organizationId: string): Promise<Membership[]> {
    return get<Membership[]>(`/api/organizations/${organizationId}/members`, this.options);
  }

  /** Adds by email; the server resolves it. Guarded by requireOrgAdmin. */
  addOrgMember(organizationId: string, email: string, role: OrgRole): Promise<unknown> {
    return post(`/api/organizations/${organizationId}/members`, { email, role }, this.options);
  }

  setOrgMemberRole(organizationId: string, userId: string, role: OrgRole): Promise<unknown> {
    return put(`/api/organizations/${organizationId}/members/${userId}`, { role }, this.options);
  }

  removeOrgMember(organizationId: string, userId: string): Promise<void> {
    return del(`/api/organizations/${organizationId}/members/${userId}`, this.options);
  }

  appPermissions(cloudAppId: string): Promise<Membership[]> {
    return get<Membership[]>(`/api/apps/${cloudAppId}/permissions`, this.options);
  }

  /** Grants by email. Guarded by requireAppAdmin. */
  grantAppRole(cloudAppId: string, email: string, role: AppRole): Promise<unknown> {
    return post(`/api/apps/${cloudAppId}/permissions`, { email, role }, this.options);
  }

  revokeAppRole(cloudAppId: string, userId: string): Promise<void> {
    return del(`/api/apps/${cloudAppId}/permissions/${userId}`, this.options);
  }

  apps(): Promise<CloudApp[]> {
    return get<CloudApp[]>("/api/apps", this.options);
  }

  createApp(input: {
    name: string;
    app_id: string;
    platform: string;
    organization_id: string;
  }): Promise<CloudApp> {
    return post<CloudApp>("/api/apps", input, this.options);
  }

  /** Guarded by requireAppAdmin server-side; cascades to channels and bundles. */
  deleteApp(cloudAppId: string): Promise<void> {
    return del(`/api/apps/${cloudAppId}`, this.options);
  }

  createOrganization(input: { name: string }): Promise<CloudOrganization> {
    return post<CloudOrganization>("/api/organizations", input, this.options);
  }

  /**
   * Creates a channel.
   *
   * `environment` is required by the server and by us: it is what selects the
   * build flavour, so a channel without one cannot be deployed to. The route
   * lives under /api/dashboard because the dashboard was its first caller - it
   * is a normal authenticated endpoint, not a UI-only one.
   */
  createChannel(input: {
    app_id: string;
    name: string;
    environment: Environment;
    /** `client` channels follow `base_channel_id` and take no uploads. */
    kind?: "release" | "client";
    base_channel_id?: string;
  }): Promise<ChannelRecord> {
    return post<ChannelRecord>("/api/dashboard/channels", input, this.options);
  }

  /** Scoped by app as well as id, so a stale id cannot delete another app's channel. */
  deleteChannel(channelId: string, cloudAppId: string): Promise<void> {
    return del(
      `/api/dashboard/channels/${channelId}?app_id=${encodeURIComponent(cloudAppId)}`,
      this.options,
    );
  }

  channels(cloudAppId: string): Promise<ChannelRecord[]> {
    return get<ChannelRecord[]>(`/api/apps/${cloudAppId}/channels`, this.options);
  }

  /**
   * The update log, newest first.
   *
   * Keyed by the *bundle* identifier rather than the app uuid, which is what
   * this endpoint accepts. Used to answer "has a device taken this version yet",
   * which is the only evidence an onboarding has that updates actually work.
   */
  updateLogs(bundleId: string, limit = 100): Promise<UpdateLogRow[]> {
    return get<UpdateLogRow[]>(
      `/api/dashboard/update-logs?app_id=${encodeURIComponent(bundleId)}&limit=${limit}`,
      this.options,
    );
  }

  /** Stores one source map of a release, so recorded stacks can be read in the app's own sources. */
  uploadSourceMap(cloudAppId: string, versionName: string, mapPath: string, map: unknown) {
    const query = new URLSearchParams({ version: versionName, path: mapPath });
    return put<unknown>(
      `/api/apps/${encodeURIComponent(cloudAppId)}/source-maps?${query.toString()}`,
      map,
      this.options,
    );
  }

  /** Stores an app's icon; uploading the bytes it already has changes nothing but `source`. */
  uploadAppIcon(cloudAppId: string, icon: RawBody, source: AppIconSource) {
    return putBytes<AppRecord & { changed: boolean }>(
      `/api/apps/${encodeURIComponent(cloudAppId)}/icon?source=${source}`,
      icon,
      this.options,
    );
  }

  /** Every uploaded bundle and native build of an app, with the channels each may be pointed at. */
  async artefacts(cloudAppId: string): Promise<AppArtefacts> {
    const response = await get<Partial<AppArtefacts> | null>(
      `/api/apps/${cloudAppId}/artefacts`,
      this.options,
    );
    return { bundles: response?.bundles ?? [], native_builds: response?.native_builds ?? [] };
  }

  channelDetail(channelId: string): Promise<ChannelDetail> {
    return get<ChannelDetail>(`/api/channels/${channelId}`, this.options);
  }

  /** The app row; `shared_builds_from` says whether its channels share builds. */
  app(cloudAppId: string): Promise<AppRecord> {
    return get<AppRecord>(`/api/apps/${cloudAppId}`, this.options);
  }

  /** Moves a channel's pointers. The server runs `canPoint` and answers `{ error, reason }` on refusal. */
  pointChannel(
    channelId: string,
    input: { bundle_id?: string; native_id?: string; rollback?: boolean; reason?: string },
  ): Promise<ChannelRecord> {
    return post<ChannelRecord>(`/api/channels/${channelId}/point`, input, this.options);
  }

  pauseChannel(channelId: string): Promise<ChannelRecord> {
    return post<ChannelRecord>(`/api/channels/${channelId}/pause`, {}, this.options);
  }

  resumeChannel(channelId: string): Promise<ChannelRecord> {
    return post<ChannelRecord>(`/api/channels/${channelId}/resume`, {}, this.options);
  }

  channelHistory(channelId: string): Promise<PointerMove[]> {
    return get<PointerMove[]>(`/api/channels/${channelId}/history`, this.options);
  }

  /** Stores the app's release public key; with `require_signature`, unsigned uploads are refused. */
  setSigning(
    cloudAppId: string,
    input: { public_key: string; require_signature: boolean },
  ): Promise<AppRecord> {
    return put<AppRecord>(`/api/apps/${cloudAppId}/signing`, input, this.options);
  }

  /** Build tracking is best-effort, so these calls take a short timeout and never wake a sleeping host. */
  createBuild(cloudAppId: string, input: BuildStart, timeoutMs: number): Promise<{ id: string }> {
    return post<{ id: string }>(`/api/apps/${cloudAppId}/builds`, input, this.quick(timeoutMs));
  }

  buildEvent(
    buildId: string,
    input: { step: BuildStep; status: BuildStepStatus; message: string },
    timeoutMs: number,
  ): Promise<unknown> {
    return post(`/api/builds/${buildId}/events`, input, this.quick(timeoutMs));
  }

  finishBuild(buildId: string, input: BuildFinish, timeoutMs: number): Promise<unknown> {
    return post(`/api/builds/${buildId}/finish`, input, this.quick(timeoutMs));
  }

  private quick(timeoutMs: number): HttpOptions {
    return { endpoint: this.options.endpoint, apiKey: this.options.apiKey, timeoutMs };
  }

  releases(cloudAppId: string, channel?: string): Promise<CloudRelease[]> {
    const query = channel ? `?channel=${encodeURIComponent(channel)}` : "";
    return get<CloudRelease[]>(`/api/apps/${cloudAppId}/releases${query}`, this.options);
  }

  /**
   * Resolves a channel by name and rejects the ones that cannot be deployed to.
   *
   * A channel without an `environment` is unusable: the environment is what
   * selects the build flavour, so there would be nothing to build. The old code
   * checked this at two separate call sites with slightly different messages.
   */
  async requireChannel(cloudAppId: string, name: string): Promise<ChannelRecord> {
    const channels = await this.channels(cloudAppId);
    const channel = channels.find((candidate) => candidate.name === name);

    if (!channel) {
      const available = channels.map((c) => c.name).join(", ") || "none";
      throw new Error(`Channel "${name}" does not exist for this app. Available: ${available}.`);
    }

    if (!channel.environment) {
      throw new Error(
        `Channel "${name}" has no environment set, so the CLI cannot tell which ` +
          "flavour to build. Set it in the dashboard, or recreate the channel with " +
          "capuchoo channel create.",
      );
    }

    return channel;
  }

  /** Registered bundle identifiers, and the flavour each declares. */
  identifiers(cloudAppId: string): Promise<AppIdentifierRow[]> {
    return get<AppIdentifierRow[]>(`/api/apps/${cloudAppId}/identifiers`, this.options);
  }

  /** `flavour` omitted means every flavour ships under this identifier. */
  registerIdentifier(
    cloudAppId: string,
    input: { bundle_id: string; platform?: string; flavour?: AppFlavour | null },
  ): Promise<AppIdentifierRow> {
    return post<AppIdentifierRow>(`/api/apps/${cloudAppId}/identifiers`, input, this.options);
  }

  removeIdentifier(cloudAppId: string, bundleId: string): Promise<void> {
    return del(`/api/apps/${cloudAppId}/identifiers/${encodeURIComponent(bundleId)}`, this.options);
  }

  uploadBundle(
    input: {
      filePath: string;
      appId: string;
      channel: string;
      platform: string;
      versionName: string;
      releaseNotes: string;
      active: boolean;
      required: boolean;
      /**
       * Native build number this bundle needs before a device may run it.
       *
       * A web bundle can depend on a native capability - a new plugin, a new
       * permission - that an older binary does not have. Serving it there means a
       * crash on launch and a rollback, and the device asks again on the next
       * check. The server holds the OTA back and offers the binary instead.
       */
      minNativeVersion?: string | undefined;
      /** The flavour this artefact was built from; the server refuses a mismatch. */
      flavour?: string | undefined;
    } & ReleaseProvenance,
  ) {
    return uploadArtifact(
      "/api/admin/upload",
      input.filePath,
      {
        app_id: input.appId,
        channel: input.channel,
        platform: input.platform,
        version_name: input.versionName,
        release_notes: input.releaseNotes,
        active: String(input.active),
        required: String(input.required),
        ...(input.minNativeVersion ? { min_update_version: input.minNativeVersion } : {}),
        ...(input.flavour ? { flavour: input.flavour } : {}),
        ...provenanceFields(input),
      },
      { ...this.options, fileField: "bundle", ...uploadLimits(input) },
    );
  }

  uploadNative(
    input: {
      filePath: string;
      appId: string;
      channel: string;
      platform: string;
      versionName: string;
      versionCode: number;
      releaseNotes: string;
      active: boolean;
      required: boolean;
      flavour?: string | undefined;
      /** Lowercase hex SHA-256 of the APK signing certificate. */
      signingCertSha256?: string | undefined;
      /** Sent only when the operator passed `--allow-cert-change`; the server still requires an admin. */
      allowCertChange?: boolean | undefined;
    } & ReleaseProvenance,
  ) {
    return uploadArtifact(
      "/api/admin/native-upload",
      input.filePath,
      {
        app_id: input.appId,
        channel: input.channel,
        platform: input.platform,
        version_name: input.versionName,
        version_code: String(input.versionCode),
        release_notes: input.releaseNotes,
        active: String(input.active),
        required: String(input.required),
        ...(input.flavour ? { flavour: input.flavour } : {}),
        ...(input.signingCertSha256 ? { signing_cert_sha256: input.signingCertSha256 } : {}),
        ...(input.allowCertChange ? { allow_cert_change: "true" } : {}),
        ...provenanceFields(input),
      },
      { ...this.options, fileField: "bundle", ...uploadLimits(input) },
    );
  }
}

/** Fields both upload endpoints accept to tie an artefact to its signature and its build record. */
export interface ReleaseProvenance {
  /** base64url P1363 ECDSA signature over the release claim. */
  signature?: string | undefined;
  buildId?: string | undefined;
  /** Upload timeout override, for tests. */
  timeoutMs?: number | undefined;
  /** Stops the upload; the request then fails with the signal's reason. */
  signal?: AbortSignal | undefined;
}

function uploadLimits(input: ReleaseProvenance): { timeoutMs?: number; signal?: AbortSignal } {
  return {
    ...(input.timeoutMs === undefined ? {} : { timeoutMs: input.timeoutMs }),
    ...(input.signal ? { signal: input.signal } : {}),
  };
}

function provenanceFields(input: ReleaseProvenance): Record<string, string> {
  return {
    ...(input.signature ? { signature: input.signature } : {}),
    ...(input.buildId ? { build_id: input.buildId } : {}),
  };
}
