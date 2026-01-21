export function formatDate(value) {
  if (!value) return ''

  const d = value.toDate ? value.toDate() : new Date(value)
  if (Number.isNaN(d.getTime())) return ''

  return d.toLocaleString()
}
