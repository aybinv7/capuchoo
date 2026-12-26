/** Reads from Capuchoo only. */
export const READ = { readOnlyHint: true, openWorldHint: false } as const;

/** Reads through to GitHub or GitLab. */
export const READ_CI = { readOnlyHint: true, openWorldHint: true } as const;

/** Adds or edits something that is easily put back. */
export const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

/** Changes what devices run, or takes something away: clients ask before calling it. */
export const CHANGE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

/** Makes GitHub or GitLab do something, each time it is called. */
export const RUN = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: true,
} as const;
