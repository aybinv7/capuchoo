import { askText, isInteractive } from "../cli/prompts.js";

/**
 * A production channel moves only once its name is typed out: at the prompt, or with `--confirm`
 * where nobody can answer one. Returns why not, or null.
 */
export async function requireProductionName(input: {
  channel: { name: string; environment: string };
  /** `--confirm`. */
  given: string | undefined;
  /** Whether a question may be asked: not under `--yes` or `--json`. */
  ask: boolean;
}): Promise<string | null> {
  const { channel, given } = input;
  if (channel.environment !== "prod") return null;
  if (given !== undefined)
    return given === channel.name
      ? null
      : `--confirm must be exactly "${channel.name}", the production channel this changes.`;
  if (!input.ask || !isInteractive())
    return `This changes production. Pass --confirm ${channel.name} to go ahead.`;
  await askText(`Type ${channel.name} to change production`, {
    flag: `--confirm ${channel.name}`,
    validate: (value) =>
      value.trim() === channel.name ? undefined : `Type ${channel.name}, or press Ctrl+C.`,
  });
  return null;
}
