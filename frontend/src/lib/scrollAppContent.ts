export function resetAppContentScroll(behavior: ScrollBehavior = 'auto'): void {
  const pane = document.querySelector('.app-content');
  if (pane instanceof HTMLElement) {
    pane.scrollTo({ top: 0, behavior });
  }
  window.scrollTo?.(0, 0);
}
