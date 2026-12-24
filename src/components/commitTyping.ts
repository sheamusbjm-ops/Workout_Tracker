/** Keyboards on phones don't always close on a button tap. This saves what is being typed first. */
export function commitTyping() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
