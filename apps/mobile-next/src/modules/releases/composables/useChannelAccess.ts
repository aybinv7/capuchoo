import type { Channel } from "@/domains/catalog/catalog.repository";
import { deliverBlock, type DeliverBlock } from "@/shared/access/deliverBlock";
import { useAccess } from "@/shared/access/useAccess";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

/** Whether this person may change what a channel serves, by the server's own rule. */
export function useChannelAccess() {
  const { app } = useWorkspace();
  const access = useAccess();

  return {
    blockFor: (channel: Channel): DeliverBlock | null =>
      deliverBlock(
        access.role.value,
        app.value?.prodRole ?? "admin",
        channel.environment === "prod",
      ),
  };
}
