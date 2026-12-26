/** What the devices list is narrowed to; null leaves that side open. */
export interface DeviceRefineState {
  /** Heard from in the last so many days. */
  activeDays: number | null;
  channelId: string | null;
  version: string | null;
}

export const UNREFINED: DeviceRefineState = { activeDays: null, channelId: null, version: null };
