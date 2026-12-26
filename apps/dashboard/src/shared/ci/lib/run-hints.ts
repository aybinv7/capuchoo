export interface ChannelHintFacts {
  ref: string;
  /** Empty: the workflow derives the channel from the ref. */
  channel: string;
  /** Where a push to the ref publishes, when the app has that channel. */
  derived: string | null;
  production: boolean;
  sharedBuilds: boolean;
}

/** The line under the channel field: where the run goes, and when that is not what a push does. */
export function channelHint(facts: ChannelHintFacts): string {
  const { ref, channel, derived } = facts;
  if (!channel)
    return "The workflow maps the ref to a channel, as on a push. Capuchoo treats that as a prod run, so it needs the prod delivery role.";
  if (facts.production && facts.sharedBuilds)
    return `This builds again for ${channel}. To give it the file already tested, use Promote on the channel's page.`;
  if (channel === derived) return `Where a push to ${ref} publishes.`;
  if (derived) return `A push to ${ref} publishes to ${derived}. This run goes to ${channel}.`;
  return `Publishes ${ref || "the ref"} to ${channel}, whichever branch it is.`;
}
