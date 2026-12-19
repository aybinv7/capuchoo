import type { StepTarget } from "@capuchoo/core";
import type {
  ChangeValue,
  DatabaseLaneEntry,
  NetworkLaneEntry,
  ResolvedFrame,
} from "@capuchoo/replay";
import type { ActivityItem } from "../composables/useSessionActivity";

const PLAIN_ID = /^[A-Za-z_][\w-]*$/;
const cssString = (value: string) => `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
const shellString = (value: string) => `'${value.replace(/'/g, `'\\''`)}'`;

/**
 * The selector a test should use to find a step's element again: the most stable locator that was
 * unique when the step happened - a test id, a hand-written id - and the recorded CSS path otherwise.
 */
export function bestLocator(target: StepTarget): string {
  if (target.testId && target.unique.testId)
    return `[${target.testId.attribute}=${cssString(target.testId.value)}]`;
  if (target.id && target.unique.id)
    return PLAIN_ID.test(target.id) ? `#${target.id}` : `[id=${cssString(target.id)}]`;
  return target.css;
}

/** The request as a cURL command, with every recorded header and the body when there was one. */
export function curlCommand(entry: NetworkLaneEntry): string {
  const parts = [`curl -X ${entry.method} ${shellString(entry.url)}`];
  for (const [name, value] of Object.entries(entry.requestHeaders))
    parts.push(`-H ${shellString(`${name}: ${value}`)}`);
  if (entry.requestBody) parts.push(`--data-raw ${shellString(entry.requestBody)}`);
  return parts.join(" \\\n  ");
}

function frameText(frame: ResolvedFrame): string {
  if (frame.original) {
    const { source, line, column, name } = frame.original;
    return `    at ${name ?? frame.fn ?? "<anonymous>"} (${source}:${line}:${column})`;
  }
  const where =
    frame.url === null ? "native" : `${frame.url}:${frame.line ?? "?"}:${frame.column ?? "?"}`;
  return frame.fn ? `    at ${frame.fn} (${where})` : `    at ${where}`;
}

/** An error's message and its stack, each frame in the app's own sources where a map placed it. */
export function stackText(message: string, frames: readonly ResolvedFrame[]): string {
  return [message, ...frames.map(frameText)].join("\n");
}

/**
 * One moment as text to hand to someone: a step with the selector that finds its element, an error
 * with its stack in source when a map placed it, a request as the command that replays it.
 */
export function activityText(item: ActivityItem, frames: readonly ResolvedFrame[] | null): string {
  switch (item.kind) {
    case "step":
      return `${item.entry.label}\n${bestLocator(item.entry.step.target)}`;
    case "error":
    case "warning":
    case "log": {
      const message = item.entry.text.split("\n", 1)[0] ?? item.entry.text;
      if (frames && frames.length > 0) return stackText(message, frames);
      return item.entry.stack ?? item.entry.text;
    }
    case "request":
    case "call":
      return `${item.entry.method} ${item.entry.url} -> ${item.entry.status ?? item.entry.error ?? "-"}\n\n${curlCommand(item.entry)}`;
    case "route":
      return item.title;
    case "change":
      return changeText(item.entry);
  }
}

/** A recorded value as it would read in SQL: NULL, a number, quoted text, or a blob's size. */
export function changeValue(value: ChangeValue): string {
  if (value === undefined) return "";
  if (value === null) return "NULL";
  if (value instanceof Uint8Array) return `<blob ${value.length} B>`;
  if (typeof value === "string") return JSON.stringify(value);
  return String(value);
}

/** The writes a database entry carries, one per line, values in column order. */
export function changeText(entry: DatabaseLaneEntry): string {
  const lines = entry.changes.map((change) => {
    const values = (change.new.length > 0 ? change.new : change.old).map(changeValue).join(", ");
    return `${change.op.toUpperCase()} ${change.table} (${values})`;
  });
  if (lines.length === 0) lines.push(`${entry.type ?? entry.kind} ${entry.table ?? ""}`.trim());
  if (entry.error) lines.push(`error: ${entry.error}`);
  return lines.join("\n");
}

/** The session in the dashboard, which is served from the API's own host, opened at `at`. */
export function sessionLink(
  endpoint: string,
  appId: string,
  recordingId: string,
  at?: number,
): string {
  const base = `${endpoint.replace(/\/+$/, "")}/apps/${encodeURIComponent(appId)}/recordings/${encodeURIComponent(recordingId)}`;
  return at !== undefined && at > 0 ? `${base}?t=${Math.round(at)}` : base;
}
