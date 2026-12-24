/**
 * Kitchen/bar ticket number, the same everywhere (printed ticket, kitchen display, admin):
 * TYPE-BRANCH-TERMINAL-NNN, e.g. "KOT-KTM-T2-011". NNN is the terminal's ticket count for
 * the day (restarts each day). Must match OrderServiceImpl.ticketNumber on the server.
 */
export function ticketNumber(type: 'KOT' | 'BOT', branchCode: string | null | undefined, terminal: string | null | undefined, n: number | string): string {
  return [type, branchCode?.trim().toUpperCase(), terminal?.trim().toUpperCase(), String(n).padStart(3, '0')]
    .filter(Boolean)
    .join('-')
}
