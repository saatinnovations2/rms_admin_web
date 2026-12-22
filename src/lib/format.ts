const money = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatMoney(value: number | null | undefined): string {
  return `Rs. ${money.format(value ?? 0)}`
}

/** For timestamps the server stores in UTC (e.g. bill dates): shown in the browser's local time. */
export function formatUtcDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const iso = /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : value + 'Z'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/** For timestamps the server has already converted to Nepal time (e.g. end-day). */
export function formatLocalDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const d = new Date(value) // no zone -> treated as local
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
}

/** Start of a local day as the UTC "yyyy-MM-ddTHH:mm:ss" string the report API expects. */
export function utcIsoForLocal(date: Date): string {
  return date.toISOString().slice(0, 19)
}
