import { readLoose, send, type Credentials } from "./transport";

/** What a phone acts on; the server's other events - devices checking in, recordings - are left out. */
export const FOLLOWED_EVENTS = ["build", "channel", "artefact", "notification"] as const;

const ANSWER_MARGIN_S = 15;

export interface ServerEvent {
  type: string;
  data: unknown;
}

/** One page of an app's live events; `reset` means some were missed and everything may have moved. */
export interface ServerEventPage {
  cursor: string;
  reset: boolean;
  events: ServerEvent[];
}

export const eventsApi = {
  /**
   * What happened to an app after `after`: at once when something did, otherwise as soon as it does
   * or once `waitSeconds` pass. Without `after` it only answers where the events are now.
   */
  poll: (credentials: Credentials, appId: string, after: string | null, waitSeconds: number) => {
    const query = new URLSearchParams({
      wait: String(waitSeconds),
      types: FOLLOWED_EVENTS.join(","),
    });
    if (after !== null) query.set("after", after);
    return send(
      credentials,
      {
        method: "GET",
        path: `/api/apps/${encodeURIComponent(appId)}/poll?${query.toString()}`,
        timeoutMs: (waitSeconds + ANSWER_MARGIN_S) * 1000,
      },
      readLoose,
    ) as Promise<ServerEventPage>;
  },
};
