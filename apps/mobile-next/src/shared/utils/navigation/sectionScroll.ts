/** Scrolls the page on screen in a section back to its top. */
export function scrollSectionToTop(section: string, behavior: ScrollBehavior): void {
  document
    .querySelector<HTMLElement>(`#view-${section} .page-current .page-content`)
    ?.scrollTo({ top: 0, behavior });
}
