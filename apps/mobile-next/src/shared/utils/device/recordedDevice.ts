import { modelLabel } from "@capuchoo/core";

type RecordedDevice = Record<string, unknown>;

const text = (value: unknown) => (typeof value === "string" ? value : null);

function parse(device: string | RecordedDevice | null | undefined): RecordedDevice {
  if (typeof device !== "string") return device ?? {};
  try {
    return (JSON.parse(device) as RecordedDevice | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * The phone a session was recorded on, as people name it, from what the recorder reported and the
 * `model_name` the server added; `fallback` when neither names one.
 */
export function recordedDeviceLabel(
  device: string | RecordedDevice | null | undefined,
  fallback: string,
): string {
  const facts = parse(device);
  return (
    modelLabel({
      model_name: text(facts.model_name),
      manufacturer: text(facts.manufacturer),
      model: text(facts.model),
    }) ?? fallback
  );
}
