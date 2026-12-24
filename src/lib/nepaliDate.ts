/**
 * Bikram Sambat (Nepali) date for a day, e.g. 24 Dec 2026 -> "2083-09-09".
 * Month lengths for BS 2075–2089 (from the nepali-date-converter data, checked against
 * Hamro Patro). Years after 2083 follow the published projections. Outside that range: null.
 */
const START = Date.UTC(2018, 3, 14) // 1 Baisakh 2075
const FIRST_YEAR = 2075
const MONTHS: number[][] = [
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2075
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 2076
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 2077
  [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 2078
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2079
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 2080
  [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 2081
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2082
  [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 2083
  [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30], // 2084
  [31, 32, 31, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 2085
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2086
  [31, 31, 32, 31, 31, 31, 30, 30, 29, 30, 30, 30], // 2087
  [30, 31, 32, 32, 30, 31, 30, 30, 29, 30, 30, 30], // 2088
  [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 30, 30], // 2089
]

/** [year, month 1-12, day] in BS for a calendar day given as year, month (1-12), day; null if out of range. */
export function toBs(year: number, month: number, day: number): [number, number, number] | null {
  let days = Math.round((Date.UTC(year, month - 1, day) - START) / 86400000)
  if (days < 0) return null
  for (let y = 0; y < MONTHS.length; y++) {
    for (let m = 0; m < 12; m++) {
      if (days < MONTHS[y][m]) return [FIRST_YEAR + y, m + 1, days + 1]
      days -= MONTHS[y][m]
    }
  }
  return null
}

/** "2083-09-09" for a Date (its local calendar day), or '' if out of range. */
export function bsDateString(d: Date): string {
  const bs = toBs(d.getFullYear(), d.getMonth() + 1, d.getDate())
  return bs ? `${bs[0]}-${String(bs[1]).padStart(2, '0')}-${String(bs[2]).padStart(2, '0')}` : ''
}
