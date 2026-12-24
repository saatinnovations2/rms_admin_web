import { Building2, MapPin } from 'lucide-react'
import { useBranchScope } from '../lib/branchScope'
import { useBranches } from '../pages/Branches'
import { useOrganization } from '../pages/Dashboard'

/**
 * Top bar: choose to see the whole organization or one branch. Every report, list and
 * dashboard that can be split by branch follows it. Hidden when there is only one branch.
 */
export default function ScopeBar() {
  const [branchId, setBranchId] = useBranchScope()
  const branches = (useBranches().data ?? []).filter((b) => b.isActive)
  const org = useOrganization().data
  if (branches.length < 2) return null
  const branch = branches.find((b) => String(b.id) === branchId)
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-slate-200 print:hidden">
      <span className="text-xs font-medium tracking-wide text-slate-500 uppercase">Viewing</span>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Organization or branch">
        <button
          type="button"
          onClick={() => setBranchId('')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${!branch ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
        >
          <Building2 className="size-4" /> {org?.name ? `${org.name} (all branches)` : 'All branches'}
        </button>
        {branches.map((b) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setBranchId(String(b.id))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${branch?.id === b.id ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
          >
            <MapPin className="size-4" /> {b.name}
            {b.code && <span className={`text-xs ${branch?.id === b.id ? 'text-brand-100' : 'text-slate-400'}`}>{b.code}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}

/** "Thamel" or "All branches": for page subtitles. */
export function useScopeLabel(): string {
  const [branchId] = useBranchScope()
  const branches = useBranches().data ?? []
  return branches.find((b) => String(b.id) === branchId)?.name ?? 'All branches'
}
