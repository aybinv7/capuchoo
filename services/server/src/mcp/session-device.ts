import { modelLabel } from "@capuchoo/core";

/** A recorded session's phone in words, from what the recorder reported and the known model name. */
export function sessionDevice(session: {
  device: unknown;
  device_id: string;
  model_name: string | null;
}): string {
  const facts = (session.device ?? {}) as { manufacturer?: unknown; model?: unknown };
  const text = (value: unknown) => (typeof value === "string" ? value : null);
  return (
    modelLabel({
      model_name: session.model_name,
      manufacturer: text(facts.manufacturer),
      model: text(facts.model),
    }) ?? session.device_id
  );
}
