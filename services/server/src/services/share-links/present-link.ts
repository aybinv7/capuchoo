import type { AppAccess } from "../../access/app-access";
import { hasAppRole, roleToDeliver } from "../../access/policy";
import { serializeShareLink } from "../../http/share-serializers";
import type { ActiveShareLink } from "../../repositories/share-links";
import { shareToken } from "./token";

/** Where a public link opens; under `/api` because that is what every deployment routes here. */
export const SHARE_PATH = "/api/share";

/** A link as its app's members see it: its address only for whoever could have made it. */
export function presentShareLink(
  secretKey: string,
  origin: string,
  { app, role }: AppAccess,
  link: ActiveShareLink,
) {
  const environment = link.channel_environment ?? link.flavour;
  const mayShare = environment && hasAppRole(role, roleToDeliver(environment, app.prod_role));
  return serializeShareLink(
    link,
    mayShare ? `${origin}${SHARE_PATH}/${shareToken(secretKey, link.id)}` : null,
  );
}
