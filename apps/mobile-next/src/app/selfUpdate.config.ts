/**
 * Where Capuchoo itself is updated and recorded from: a Capuchoo server and a channel, set per
 * flavour in `build/<env>/.env.<env>`. Both or neither - with only one, updates stay off rather
 * than checking a channel nobody chose.
 */
const apiUrl = import.meta.env.VITE_UPDATE_API_URL?.trim() ?? "";
const channel = import.meta.env.VITE_UPDATE_CHANNEL?.trim() ?? "";

export const selfUpdates = {
  apiUrl,
  channel,
  enabled: apiUrl.length > 0 && channel.length > 0,
} as const;
