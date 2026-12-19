import {
  DEFAULT_RECORDING_POLICY,
  RECORDING_MODES,
  type RecordingMode,
  type RecordingPolicyPatch,
  type RecordingTrigger,
} from "@capuchoo/core";

/** A stored patch read back; anything that does not parse is an empty patch, never a throw. */
export function parsePatch(json: string | null | undefined): RecordingPolicyPatch {
  if (!json) return {};
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as RecordingPolicyPatch)
      : {};
  } catch {
    return {};
  }
}

/** What the app layer settles to: its patch over the defaults, for the fields the phone edits. */
export function appLayer(patch: RecordingPolicyPatch) {
  return {
    mode: (patch.mode ?? DEFAULT_RECORDING_POLICY.mode) as RecordingMode,
    ceiling: (patch.ceiling ?? DEFAULT_RECORDING_POLICY.ceiling) as RecordingMode,
    triggers: [...(patch.triggers ?? DEFAULT_RECORDING_POLICY.triggers)] as RecordingTrigger[],
    wifiOnly: patch.wifiOnly ?? DEFAULT_RECORDING_POLICY.wifiOnly,
    sampleRate: patch.sampleRate ?? DEFAULT_RECORDING_POLICY.sampleRate,
  };
}

/**
 * The patch to send when one field changes. The server replaces a layer's whole patch, so every
 * other field the layer already set is carried over - changing the mode on a phone must not wipe
 * the tracks someone set on the dashboard. Raising the mode above the ceiling raises the ceiling
 * with it, since the server would otherwise clamp what was just chosen.
 */
export function withChange(
  patch: RecordingPolicyPatch,
  change: Pick<RecordingPolicyPatch, "mode" | "triggers" | "wifiOnly">,
): RecordingPolicyPatch {
  const next: RecordingPolicyPatch = { ...patch, ...change };
  if (change.mode) {
    const ceiling = next.ceiling ?? DEFAULT_RECORDING_POLICY.ceiling;
    if (RECORDING_MODES.indexOf(change.mode) > RECORDING_MODES.indexOf(ceiling))
      next.ceiling = change.mode;
  }
  return next;
}
