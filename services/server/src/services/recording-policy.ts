import {
  resolveRecordingPolicy,
  type RecordingPolicyRequest,
  type ResolvedRecordingPolicy,
} from "@capuchoo/core";
import type { Deps } from "../http/context";
import { findAppByBundleId } from "../repositories/apps";
import { listChannels } from "../repositories/channels";
import type { Device } from "../db/schema";
import { findDevice } from "../repositories/devices";
import { listAssets } from "../repositories/recording-assets";
import { layersFor, listRules } from "../repositories/recording-rules";
import { resolveDeviceChannel } from "./channel-resolution";
import { cachedPromotedReleases, promotedReleasesOf } from "./promoted-releases";

export type DevicePolicyAnswer =
  | { status: "unknown_app" }
  | {
      status: "unchanged";
      version: string;
      appId: string;
      deviceUuid: string | null;
      liveUntil: number | null;
    }
  | {
      status: "policy";
      policy: ResolvedRecordingPolicy;
      knownAssets: string[];
      appId: string;
      deviceUuid: string | null;
    };

export function cachedRules(deps: Deps, appId: string) {
  return deps.cache.get(`app:${appId}`, "recording-rules", () => listRules(deps.db, appId));
}

function cachedAssetPaths(deps: Deps, appId: string, versionName: string) {
  return deps.cache.get(`app:${appId}`, `recording-assets:${versionName}`, async () =>
    (await listAssets(deps.db, appId, versionName)).map((asset) => asset.path),
  );
}

/** What this device should record, resolved from the app, channel and device rules. */
export async function policyForDevice(
  deps: Deps,
  request: RecordingPolicyRequest,
): Promise<DevicePolicyAnswer> {
  const identity = await deps.cache.get("identity", request.appId, () =>
    findAppByBundleId(deps.db, request.appId),
  );
  if (!identity) return { status: "unknown_app" };
  const appId = identity.app.id;

  const [channels, device, rules, releases] = await Promise.all([
    deps.cache.get(`app:${appId}`, "channels", () => listChannels(deps.db, appId)),
    findDevice(deps.db, appId, request.deviceId),
    cachedRules(deps, appId),
    cachedPromotedReleases(deps, appId),
  ]);
  const { channel } = resolveDeviceChannel({
    channels,
    device,
    reported: request.channel ?? undefined,
    promoted: promotedReleasesOf(releases, {
      platform: request.platform,
      versionName: request.versionName,
      versionCode: request.versionCode ?? device?.version_code,
    }),
  });

  const policy = resolveRecordingPolicy(layersFor(rules, channel?.id ?? null, device?.id ?? null), {
    deviceId: request.deviceId,
    now: deps.now().getTime(),
  });
  if (request.known === policy.version) {
    return {
      status: "unchanged",
      version: policy.version,
      appId,
      deviceUuid: device?.id ?? null,
      liveUntil: policy.liveUntil,
    };
  }

  const wantsAssets = policy.tracks.replay && (policy.mode !== "off" || policy.ceiling !== "off");
  const knownAssets = wantsAssets ? await cachedAssetPaths(deps, appId, request.versionName) : [];
  return { status: "policy", policy, knownAssets, appId, deviceUuid: device?.id ?? null };
}

/** The policy a known device resolves to now, from its app, channel and own rules. */
export async function resolvedPolicyOf(deps: Deps, device: Device) {
  const [channels, rules, releases] = await Promise.all([
    deps.cache.get(`app:${device.app_id}`, "channels", () => listChannels(deps.db, device.app_id)),
    cachedRules(deps, device.app_id),
    cachedPromotedReleases(deps, device.app_id),
  ]);
  const { channel } = resolveDeviceChannel({
    channels,
    device,
    reported: device.reported_channel ?? undefined,
    promoted: promotedReleasesOf(releases, {
      platform: device.platform,
      versionName: device.version_name,
      versionCode: device.version_code,
    }),
  });
  const policy = resolveRecordingPolicy(layersFor(rules, channel?.id ?? null, device.id), {
    deviceId: device.device_id,
    now: deps.now().getTime(),
  });
  return { policy, channelId: channel?.id ?? null };
}

/**
 * Holds a device's request open while its policy is unchanged, for up to `waitMs`: a rule change
 * for the app, a live deadline passing, or an agent asking to assist this device answers it at
 * once. This is how a device goes live, or is asked for help, in about a second.
 */
export async function listenForPolicy(
  deps: Deps,
  request: RecordingPolicyRequest,
  waitMs: number,
  signal: AbortSignal,
  onFirstAnswer?: (answer: DevicePolicyAnswer) => void,
  /** The assist invite the device already has, which must not cut its wait short again. */
  seenInvite: string | null = null,
  /** The live room the device is already streaming to, or has been told of. */
  seenWatch: string | null = null,
): Promise<DevicePolicyAnswer> {
  const deadline = Date.now() + waitMs;
  let answer = await policyForDevice(deps, request);
  onFirstAnswer?.(answer);
  while (answer.status === "unchanged" && !signal.aborted) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const untilLiveEnds =
      answer.liveUntil === null ? remaining : answer.liveUntil - deps.now().getTime() + 250;
    const invite = deps.assist.inviteFor(answer.appId, request.deviceId);
    if (invite && invite.session !== seenInvite) break;
    const watch = deps.watch.inviteFor(answer.appId, request.deviceId);
    if (watch && watch.room !== seenWatch) break;
    await deps.hub.waitFor(
      answer.appId,
      ["recording_rule", "assist", "live_watch"],
      Math.max(0, Math.min(remaining, untilLiveEnds)),
      signal,
    );
    if (signal.aborted) break;
    answer = await policyForDevice(deps, request);
  }
  return answer;
}
