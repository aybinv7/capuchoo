import { inspectAppIcon, type AppIconInfo } from "@capuchoo/core";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { toValue, type MaybeRefOrGetter } from "vue";
import { queryKeys } from "@/shared/api/query-keys";
import { notifyError } from "@/shared/lib/notify";
import { removeAppIcon, uploadAppIcon } from "../services/app-settings.service";

export class IconRefusedError extends Error {
  override readonly name = "IconRefusedError";
}

/**
 * Checks a picked file with the server's own rule before sending it, so a wrong file is refused
 * at once with the reason instead of after an upload.
 */
export async function readIconFile(file: File): Promise<AppIconInfo> {
  const inspection = inspectAppIcon(new Uint8Array(await file.arrayBuffer()));
  if (!inspection.ok) throw new IconRefusedError(inspection.message);
  return inspection.icon;
}

/** Upload, replace and removal of one app's icon. */
export function useAppIcon(appId: MaybeRefOrGetter<string>) {
  const client = useQueryClient();
  const id = () => toValue(appId);
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.me() }),
      client.invalidateQueries({ queryKey: queryKeys.appDetail(id()) }),
    ]);

  const upload = useMutation({
    mutationFn: (file: File) => uploadAppIcon(id(), file),
    onSuccess: refresh,
  });

  const remove = useMutation({
    mutationFn: () => removeAppIcon(id()),
    onSuccess: refresh,
    onError: notifyError,
  });

  return { upload, remove };
}
