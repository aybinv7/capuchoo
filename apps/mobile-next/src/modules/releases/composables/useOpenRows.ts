/**
 * Which rows of a list are open. The rows `startsOpen` names open by themselves, once each, so one
 * the reader closed stays closed while the list is refreshed under it.
 */
export function useOpenRows(startsOpen: () => readonly string[]) {
  const open = ref(new Set<string>());
  const seen = new Set<string>();

  watch(
    startsOpen,
    (ids) => {
      const fresh = ids.filter((id) => !seen.has(id));
      if (fresh.length === 0) return;
      for (const id of fresh) seen.add(id);
      open.value = new Set([...open.value, ...fresh]);
    },
    { immediate: true },
  );

  function toggle(id: string): void {
    const next = new Set(open.value);
    if (!next.delete(id)) next.add(id);
    open.value = next;
  }

  return { open, toggle };
}
