import type { Device } from "../db/schema";

/**
 * A device as the API returns it: 64-bit counts as numbers, and without the key that ties a phone
 * to its reinstalls - whoever holds that key can claim the device's row.
 */
export function serializeDevice<T extends Device>(row: T) {
  const { stable_key: _, mem_used_bytes: memory, ...device } = row;
  return { ...device, mem_used_bytes: memory === null ? null : Number(memory) };
}
