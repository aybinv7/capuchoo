import { badRequest } from "../../lib/errors";

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/** A channel's name goes into URLs, CI inputs and the app's own configuration. */
export function requireChannelName(name: string): string {
  if (!NAME.test(name))
    throw badRequest(
      "A channel name uses letters, digits, . _ - and starts with a letter or digit",
    );
  return name;
}
