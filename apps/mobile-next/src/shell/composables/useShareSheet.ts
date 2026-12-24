import { roleRank, SHARE_LINK_LIMITS, type AppRole } from "@capuchoo/core";
import { findApp } from "@/domains/accounts/accounts.repository";
import { listChannels, listNatives } from "@/domains/catalog/catalog.repository";
import { findDownload, type Download } from "@/domains/downloads/downloads.repository";
import { linkBlock, shareOptions, type SharedBuild } from "@/domains/sharing/shareOptions";
import { useAccess } from "@/shared/access/useAccess";
import { getDatabase, useReactiveQuery } from "@/shared/database";
import type { DownloadRequest } from "@/shared/downloads/downloadBridge";
import { appShare, type ShareSubject } from "@/shared/sharing/appShare";
import { useSendFile } from "@/shared/sharing/useSendFile";
import { useSendLink } from "@/shared/sharing/useSendLink";
import { useShareLinks } from "@/shared/sharing/useShareLinks";
import { useWorkspace } from "@/shared/workspace/useWorkspace";

function fromLibrary(row: Download | null): SharedBuild | null {
  return row
    ? {
        id: row.artefact_id,
        version_name: row.version_name,
        version_code: row.version_code,
        flavour: row.flavour,
        size_bytes: row.expected_bytes || row.bytes,
        sha256: row.expected_sha256,
      }
    : null;
}

const identity = (subject: ShareSubject | null): string =>
  subject ? `${subject.accountId}|${subject.appId}|${subject.nativeId ?? ""}` : "";

/**
 * Everything the Share sheet decides: what can be shared, which of it is picked, whether this role
 * may make a link to it, the link that already exists, and the file. A build from the library may
 * belong to an app whose catalogue this phone never synced, so its own row stands in. Reads `app`,
 * `channel`, `native_build` and `download`.
 */
export function useShareSheet() {
  const { app: here } = useWorkspace();
  const access = useAccess();
  const { subject, isOpen } = appShare;
  const picked = ref<string | null>(null);
  const days = ref<number>(SHARE_LINK_LIMITS.defaultDays);
  const another = ref(false);

  const query = useReactiveQuery(
    async () => {
      const current = subject.value;
      if (!current) return null;
      const { db } = getDatabase();
      const [app, channels, natives, download] = await Promise.all([
        findApp(db, current.accountId, current.appId),
        listChannels(db, current.accountId, current.appId),
        listNatives(db, current.accountId, current.appId),
        current.nativeId ? findDownload(db, current.accountId, current.nativeId) : null,
      ]);
      const build = current.nativeId
        ? (natives.find((row) => row.id === current.nativeId) ?? fromLibrary(download))
        : null;
      return {
        of: identity(current),
        app,
        build,
        options: app ? shareOptions(channels, natives, build) : [],
      };
    },
    {
      tables: ["app", "channel", "native_build", "download"],
      queryKey: () => ["share:subject", identity(subject.value)],
    },
  );

  /** A changed subject keeps the last one's rows until its own arrive; those must not be shown. */
  const facts = computed(() =>
    query.data.value?.of === identity(subject.value) ? query.data.value : null,
  );
  const app = computed(() => facts.value?.app ?? null);
  const role = computed<AppRole>(() => {
    const row = app.value;
    if (!row) return "viewer";
    return here.value?.accountId === row.account_id
      ? (access.override.value ?? row.role)
      : row.role;
  });
  const options = computed(() =>
    (facts.value?.options ?? []).map((option) => ({
      ...option,
      block: linkBlock(option, role.value, app.value?.prod_role ?? "admin"),
    })),
  );
  const selected = computed(() => {
    const list = options.value;
    const first = facts.value?.build ? list[0] : list.find((option) => !option.block);
    return list.find((option) => option.key === picked.value) ?? first ?? list[0] ?? null;
  });

  const links = useShareLinks(
    () => {
      const row = app.value;
      return row && roleRank(role.value) >= roleRank("developer")
        ? { accountId: row.account_id, appId: row.id }
        : null;
    },
    () => isOpen.value,
  );
  const existing = computed(() => {
    const option = selected.value;
    if (!option || another.value) return null;
    return (
      links.links.value.find(
        (link) =>
          link.url !== null &&
          link.target === option.target &&
          (link.channel_id ?? link.native_id) === option.id,
      ) ?? null
    );
  });

  const file = useSendFile(
    computed<DownloadRequest | null>(() => {
      const row = app.value;
      const build = selected.value?.build;
      if (!row || !build) return null;
      return {
        accountId: row.account_id,
        artefactId: build.id,
        appId: row.id,
        appName: row.name,
        bundleId: row.bundle_id,
        versionName: build.version_name,
        versionCode: build.version_code,
        flavour: build.flavour,
        expectedSha256: build.sha256,
        expectedBytes: build.size_bytes,
      };
    }),
  );
  const sender = useSendLink();

  async function sendLink(): Promise<void> {
    const option = selected.value;
    const row = app.value;
    if (!option || !row || option.block) return;
    const link =
      existing.value ??
      (await links.create({ target: option.target, id: option.id, expires_in_days: days.value }));
    if (!link) return;
    another.value = false;
    await sender.send(link, row.name);
  }

  watch(isOpen, (open) => {
    if (!open) {
      file.forget();
      return;
    }
    picked.value = null;
    another.value = false;
    days.value = SHARE_LINK_LIMITS.defaultDays;
  });
  watch(
    () => selected.value?.key,
    () => {
      another.value = false;
    },
  );

  return {
    isOpen,
    close: appShare.close,
    app,
    loaded: computed(() => facts.value !== null),
    options,
    selected,
    pick: (key: string) => {
      picked.value = key;
    },
    days,
    existing,
    another,
    links,
    file,
    sendLink,
    copyLink: sender.copy,
  };
}
