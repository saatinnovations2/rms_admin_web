import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useBranches } from '../pages/Branches'

/**
 * What the admin is looking at: the whole organization ('' = all branches) or one branch
 * (its id, as a string like the pages' own branch filters). Chosen once in the bar at the
 * top and used by every page that can show one branch; remembered in this browser.
 */
type Scope = { branchId: string; setBranchId: (id: string) => void }

const KEY = 'rms.viewBranch'
const ScopeContext = createContext<Scope | null>(null)

export function BranchScopeProvider({ children }: { children: ReactNode }) {
  const branches = useBranches()
  const [branchId, setState] = useState<string>(() => {
    try {
      return localStorage.getItem(KEY) ?? ''
    } catch {
      return ''
    }
  })
  const setBranchId = useCallback((id: string) => {
    setState(id)
    try {
      localStorage.setItem(KEY, id)
    } catch {
      // storage off: still works for this visit
    }
  }, [])
  // A branch that was removed or turned off: back to the whole organization
  useEffect(() => {
    const list = branches.data
    if (!list || !branchId) return
    if (!list.some((b) => String(b.id) === branchId && b.isActive)) setBranchId('')
  }, [branches.data, branchId, setBranchId])
  const value = useMemo(() => ({ branchId, setBranchId }), [branchId, setBranchId])
  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>
}

/** [branchId, setBranchId]: '' = whole organization. Works like useState(''). */
export function useBranchScope(): [string, (id: string) => void] {
  const ctx = useContext(ScopeContext)
  const [local, setLocal] = useState('')
  return ctx ? [ctx.branchId, ctx.setBranchId] : [local, setLocal]
}
