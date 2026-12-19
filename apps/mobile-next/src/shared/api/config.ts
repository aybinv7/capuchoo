/** How long one call may take before it is abandoned as unanswered. */
export const API_TIMEOUT_MS = 20_000;

/** Recording segments, assets and uploads carry far more bytes than a JSON answer. */
export const BINARY_TIMEOUT_MS = 60_000;
