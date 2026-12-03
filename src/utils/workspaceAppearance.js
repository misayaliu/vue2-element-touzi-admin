export const DEFAULT_ACCENT = '#405980'

export const accents = [
  { name: '冷蓝', value: DEFAULT_ACCENT },
  { name: '石墨', value: '#475569' },
  { name: '钴蓝', value: '#285BC7' },
  { name: '暖铜', value: '#97531F' }
]

export function normalizeAccent(value) {
  const hex = String(value || '').trim()
  return /^#?[0-9a-f]{6}$/i.test(hex) ? '#' + hex.replace(/^#/, '').toUpperCase() : ''
}

function luminance(rgb) {
  const linear = rgb.map(value => {
    const channel = value / 255
    return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4
  })
  return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2]
}

export function displayAccent(value) {
  const hex = normalizeAccent(value) || DEFAULT_ACCENT
  let rgb = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16))
  // Keep accent text and the text on filled buttons readable.
  while (1.05 / (luminance(rgb) + .05) < 5.25) {
    rgb = rgb.map(channel => Math.floor(channel * .91))
  }
  return '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('').toUpperCase()
}

const storageKey = scope => 'erp.workspace.appearance.' + scope

export function readAccent(scope) {
  if (!scope) return DEFAULT_ACCENT
  try { return normalizeAccent(window.localStorage.getItem(storageKey(scope))) || DEFAULT_ACCENT }
  catch (_) { return DEFAULT_ACCENT }
}

export function saveAccent(scope, value) {
  if (!scope) return
  try { window.localStorage.setItem(storageKey(scope), value) }
  catch (_) { /* The current session can still use the selected accent. */ }
}
