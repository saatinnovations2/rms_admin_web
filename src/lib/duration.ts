/** "HH:mm:ss" -> seconds (0 if blank or unreadable). */
export function toSeconds(v: string | null | undefined): number {
  if (!v) return 0
  const p = v.split(':').map(Number)
  if (p.some(Number.isNaN)) return 0
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2]
  if (p.length === 2) return p[0] * 3600 + p[1] * 60
  return p[0] * 60
}

/** Seconds -> "12m 30s" / "1h 05m". */
export function humanDuration(seconds: number): string {
  if (!seconds) return '0m'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.round(seconds % 60)
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`
  return s ? `${m}m ${String(s).padStart(2, '0')}s` : `${m}m`
}
