import type { StepTarget } from "@capuchoo/core";
import type { NetworkLaneEntry, ResolvedFrame } from "@capuchoo/replay";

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
