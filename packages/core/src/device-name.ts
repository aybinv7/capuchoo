/** What a device reports about its hardware, and what the server knows the model is sold as. */
export interface DeviceHardware {
  model_name?: string | null | undefined;
  manufacturer?: string | null | undefined;
  model?: string | null | undefined;
}

export interface NamedDevice extends DeviceHardware {
  device_name?: string | null | undefined;
}

/**
 * The hardware in words: "Redmi Note 14" when the server knows the model code, else the maker and
 * the code, else null.
 */
export function modelLabel(device: DeviceHardware): string | null {
  if (device.model_name) return device.model_name;
  const { manufacturer, model } = device;
  if (!manufacturer || !model) return model || manufacturer || null;
  return model.toLowerCase().startsWith(manufacturer.toLowerCase())
    ? model
    : `${manufacturer} ${model}`;
}

/**
 * What a person would call the device: the name its owner gave it, else its hardware. Many phones
 * ship with their model code as their name, which is not a name anyone gave.
 */
export function deviceLabel(device: NamedDevice): string | null {
  const own = device.device_name?.trim();
  return own && own !== device.model?.trim() ? own : modelLabel(device);
}
