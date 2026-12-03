/**
 * Resolve a route label without ever exposing a raw i18n key to the UI.
 * Translation is preferred; route metadata remains the reliable fallback.
 */
export function resolveRouteTitle(i18n, route) {
  const item = route || {}
  const name = item.name || item.path || ''
  const key = name ? `commons.${name}` : ''
  if (key && i18n && typeof i18n.$te === 'function' && i18n.$te(key)) {
    return i18n.$t(key)
  }
  return (item.meta && item.meta.title) || item.title || name
}
