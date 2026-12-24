import { themeForRoute } from './logic/theme'

/** Put a theme on the page, and on the phone's status bar. The colors are in theme.css. */
export function showTheme(route: string, saved: unknown) {
  const theme = themeForRoute(route, saved)
  document.documentElement.dataset.theme = theme.id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.page)
}
