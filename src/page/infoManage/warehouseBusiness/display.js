export function money(value) {
  const [whole, decimal = ''] = String(value == null ? '0' : value).split('.')
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + decimal.padEnd(2, '0')
}

export function dateTime(value) {
  return value ? value.replace('T', ' ').slice(0, 16) : '—'
}
