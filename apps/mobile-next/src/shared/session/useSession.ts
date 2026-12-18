import { useStorage, type RemovableRef } from "@vueuse/core";
import { computed, readonly, shallowRef, type ComputedRef, type DeepReadonly, type Ref } from "vue";
import type { Credentials } from "@/shared/api/http";
import { readVault, writeVault, type VaultEntry } from "./vault";

const CONTEXT_KEY = "capuchoo.context";

interface StoredContext {
  accountId: string | null;
  /** The organization last chosen on each account, so switching back lands where it was. */
  organizations: Record<string, string>;
}

const entries = shallowRef<VaultEntry[]>([]);
let context: RemovableRef<StoredContext> | null = null;
let queue: Promise<void> = Promise.resolve();

function contextRef(): RemovableRef<StoredContext> {
  context ??= useStorage<StoredContext>(
    CONTEXT_KEY,
    { accountId: null, organizations: {} },
    undefined,
    { mergeDefaults: true },
  );
  return context;
}

/** Vault writes are serialised: two quick changes must not race and drop one of them. */
function persist(next: VaultEntry[]): Promise<void> {
  entries.value = next;
  queue = queue.catch(() => undefined).then(() => writeVault(next));
  return queue;
}

/** Reads the vault before the shell mounts. A vault that cannot be read starts empty, loudly. */
export async function restoreSession(): Promise<void> {
  try {
    entries.value = await readVault();
  } catch (error) {
    console.error("[session] the vault could not be read; starting signed out", error);
    entries.value = [];
  }
  const stored = contextRef();
  if (stored.value.accountId && !entries.value.some((e) => e.id === stored.value.accountId))
    stored.value = { ...stored.value, accountId: entries.value[0]?.id ?? null };
}

export function credentialsOf(accountId: string): Credentials | null {
  const entry = entries.value.find((e) => e.id === accountId);
  if (!entry?.token) return null;
  if (entry.expiresAt && Date.parse(entry.expiresAt) <= Date.now()) return null;
  return { endpoint: entry.endpoint, token: entry.token };
}

export interface Session {
  accounts: Readonly<Ref<DeepReadonly<VaultEntry[]>>>;
  accountId: ComputedRef<string | null>;
  organizationId: ComputedRef<string | null>;
  account: ComputedRef<DeepReadonly<VaultEntry> | null>;
  /** Adds or replaces one account and makes it the active one. */
  remember: (entry: VaultEntry) => Promise<void>;
  /** Keeps the account but drops its token: it stays listed and asks for a sign-in. */
  expire: (accountId: string) => Promise<void>;
  forget: (accountId: string) => Promise<void>;
  switchTo: (accountId: string, organizationId?: string | null) => void;
  chooseOrganization: (organizationId: string) => void;
}

/**
 * Every server this phone is signed in to, and which account and organization the screens show.
 * A token belongs to a user on one server, not to an organization, so switching organization is
 * local and switching server is only a different token - nobody signs out to change context.
 */
export function useSession(): Session {
  const stored = contextRef();
  const accountId = computed(() => stored.value.accountId);

  return {
    accounts: readonly(entries),
    accountId,
    organizationId: computed(() =>
      accountId.value ? (stored.value.organizations[accountId.value] ?? null) : null,
    ),
    account: computed(() => entries.value.find((e) => e.id === accountId.value) ?? null),
    remember: async (entry) => {
      await persist([...entries.value.filter((e) => e.id !== entry.id), entry]);
      stored.value = { ...stored.value, accountId: entry.id };
    },
    expire: async (id) => {
      await persist(entries.value.map((e) => (e.id === id ? { ...e, token: null } : e)));
    },
    forget: async (id) => {
      const rest = entries.value.filter((e) => e.id !== id);
      await persist(rest);
      const { [id]: _dropped, ...organizations } = stored.value.organizations;
      stored.value = {
        accountId: stored.value.accountId === id ? (rest[0]?.id ?? null) : stored.value.accountId,
        organizations,
      };
    },
    switchTo: (id, organization) => {
      const organizations = { ...stored.value.organizations };
      if (organization) organizations[id] = organization;
      stored.value = { accountId: id, organizations };
    },
    chooseOrganization: (organization) => {
      const id = stored.value.accountId;
      if (!id) return;
      stored.value = {
        ...stored.value,
        organizations: { ...stored.value.organizations, [id]: organization },
      };
    },
  };
}
