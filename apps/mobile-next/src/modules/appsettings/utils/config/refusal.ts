import { ApiError } from "@/shared/api/errors";

/** Why the server did not make a change, as far as the screen has something to do about it. */
export type SettingRefusal =
  /** Somebody changed it first; the list has been read again. */
  | { kind: "changed" }
  /** Production would be served something else; the server wants these words typed. */
  | { kind: "confirm"; phrase: string }
  /** A value already saved does not fit what the setting would become. */
  | { kind: "misfit" }
  | { kind: "exists" }
  | { kind: "other"; cause: unknown };

export function settingRefusal(cause: unknown): SettingRefusal {
  if (!(cause instanceof ApiError) || cause.status !== 409) return { kind: "other", cause };
  switch (cause.reason) {
    case "setting_changed":
      return { kind: "changed" };
    case "confirm_production":
      return typeof cause.details.confirm === "string"
        ? { kind: "confirm", phrase: cause.details.confirm }
        : { kind: "other", cause };
    case "value_does_not_fit":
      return { kind: "misfit" };
    case "setting_exists":
      return { kind: "exists" };
    default:
      return { kind: "other", cause };
  }
}
