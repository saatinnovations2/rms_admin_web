import { useEffect, useMemo, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLiveTopic } from '../lib/live'
import { useBranches } from '../pages/Branches'

/**
 * Keeps the admin screens current without asking the server every few seconds.
 *
 * The server publishes a tiny "something changed" message on /topic/admin/{branchCode}
 * whenever an order, the kitchen or a bill changes in that branch (only branches of this
 * restaurant can be subscribed to). This component listens for all branches and marks the
 * matching screen data as stale. React Query then reloads only what is on screen now: a page
 * that isn't open costs nothing. Bursts (e.g. a whole order being billed) are merged into
 * one reload, and after a lost connection everything visible reloads once to catch up.
 */
export default function SalesLive() {
  const branches = useBranches()
  const codes = useMemo(() => (branches.data ?? []).map((b) => b.code).filter(Boolean), [branches.data])
  const qc = useQueryClient()
  const pending = useRef<Set<string>>(new Set())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])

  const flush = () => {
    const what = pending.current
    pending.current = new Set()
    timer.current = null
    const keys: string[][] = [['orders'], ['order'], ['kitchen']] // Live tables has its own topic
    if (what.has('guest-order') || what.has('all')) keys.push(['guest-orders'])
    if (what.has('bill') || what.has('all')) keys.push(['bills'], ['bill'], ['stat-day'], ['report'], ['credit'], ['credit-summaries'], ['inv-stock'], ['inv-moves'], ['inv-usage'])
    keys.forEach((queryKey) => void qc.invalidateQueries({ queryKey }))
  }
  const onEvent = (what: string) => {
    pending.current.add(what)
    if (!timer.current) timer.current = setTimeout(flush, 700)
  }

  return (
    <>
      {codes.map((code) => (
        <BranchListener key={code} code={code} onEvent={onEvent} />
      ))}
    </>
  )
}

function BranchListener({ code, onEvent }: { code: string; onEvent: (what: string) => void }) {
  useLiveTopic(
    `/topic/admin/${code}`,
    (body) => {
      let what = 'order'
      try {
        what = (JSON.parse(body ?? '{}') as { what?: string }).what ?? 'order'
      } catch {
        /* keep default */
      }
      onEvent(what)
    },
    () => onEvent('all'),
  )
  return null
}
