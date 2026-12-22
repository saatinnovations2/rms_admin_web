import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Badge, Button, Card, Checkbox, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import type { Plan } from './types'
import { limitText } from './common'

export default function Plans() {
  const qc = useQueryClient()
  const toast = useToast()
  const plans = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api<Plan[]>('/platform/plans') })
  const [editing, setEditing] = useState<Plan | 'new' | null>(null)
  return (
    <>
      <PageHeader
        title="Plans"
        description="What restaurants can subscribe to. Changing a plan's limits applies to everyone on it straight away."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> New plan
          </Button>
        }
      />
      <Card>
        {plans.isLoading ? (
          <Spinner />
        ) : plans.error ? (
          <div className="p-4">
            <ErrorBanner error={plans.error} onRetry={() => plans.refetch()} />
          </div>
        ) : (plans.data ?? []).length === 0 ? (
          <EmptyState title="No plans yet">Create at least one plan (a free trial is a good start) before registering restaurants.</EmptyState>
        ) : (
          <Table
            head={
              <>
                <Th>Plan</Th>
                <Th className="text-right">Price</Th>
                <Th className="text-right">Length</Th>
                <Th className="text-right">Branches</Th>
                <Th className="text-right">Staff</Th>
                                <Th className="text-right">Terminals</Th>
                <Th className="text-right">Bills / month</Th>
                <Th className="text-right">Restaurants</Th>
                <Th>Status</Th>
                <Th />
              </>
            }
          >
            {plans.data!.map((p) => (
              <tr key={p.id} className="hover:bg-slate-50/60">
                <Td className="font-medium text-slate-900">
                  {p.name}
                  {p.description && <div className="max-w-xs truncate text-xs font-normal text-slate-500">{p.description}</div>}
                </Td>
                <Td className="text-right tabular-nums">{Number(p.price) === 0 ? 'Free' : formatMoney(p.price)}</Td>
                <Td className="text-right tabular-nums">{p.durationInDays} days</Td>
                <Td className="text-right">{limitText(p.maxBranches)}</Td>
                <Td className="text-right">{limitText(p.maxEmployees)}</Td>
                                <Td className="text-right">{limitText(p.maxTerminals)}</Td>
                <Td className="text-right">{limitText(p.maxMonthlySales)}</Td>
                <Td className="text-right tabular-nums">{p.restaurantCount}</Td>
                <Td>{p.active ? <Badge tone="green">Available</Badge> : <Badge>Hidden</Badge>}</Td>
                <Td className="text-right">
                  <Button variant="ghost" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`} title="Edit">
                    <Pencil className="size-4" />
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && (
        <PlanForm
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(name) => {
            qc.invalidateQueries({ queryKey: ['platform'] })
            setEditing(null)
            toast(`${name} saved`)
          }}
        />
      )}
    </>
  )
}

const toNum = (v: string) => (v.trim() === '' ? null : Number(v))

function PlanForm({ plan, onClose, onSaved }: { plan: Plan | null; onClose: () => void; onSaved: (name: string) => void }) {
  const [f, setF] = useState({
    name: plan?.name ?? '',
    price: plan ? String(plan.price) : '',
    durationInDays: plan ? String(plan.durationInDays) : '365',
    maxBranches: plan?.maxBranches != null ? String(plan.maxBranches) : '',
    maxEmployees: plan?.maxEmployees != null ? String(plan.maxEmployees) : '',
        maxMonthlySales: plan?.maxMonthlySales != null ? String(plan.maxMonthlySales) : '',
    maxTerminals: plan?.maxTerminals != null ? String(plan.maxTerminals) : '',
    description: plan?.description ?? '',
  })
  const [active, setActive] = useState(plan?.active ?? true)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: f.name,
        price: toNum(f.price),
        durationInDays: toNum(f.durationInDays),
        maxBranches: toNum(f.maxBranches),
        maxEmployees: toNum(f.maxEmployees),
                maxMonthlySales: toNum(f.maxMonthlySales),
        maxTerminals: toNum(f.maxTerminals),
        description: f.description || null,
        active,
      }
      return plan ? api(`/platform/plans/${plan.id}`, { method: 'PUT', body }) : api('/platform/plans', { method: 'POST', body })
    },
    onSuccess: () => onSaved(f.name),
  })
  return (
    <Modal
      open
      wide
      title={plan ? `Edit ${plan.name}` : 'New plan'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onClick={() => save.mutate()} disabled={!f.name.trim() || f.price === '' || !f.durationInDays}>
            {plan ? 'Save changes' : 'Create plan'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <Field label="Name">
              <Input value={f.name} onChange={set('name')} placeholder="e.g. Basic, Pro, Free trial" autoFocus />
            </Field>
          </div>
          <Field label="Price (Rs.)" hint="0 for a free trial">
            <Input type="number" min={0} value={f.price} onChange={set('price')} />
          </Field>
          <Field label="Length (days)">
            <Input type="number" min={1} value={f.durationInDays} onChange={set('durationInDays')} />
          </Field>
          <div />
          <Field label="Max branches" hint="Empty = unlimited">
            <Input type="number" min={1} value={f.maxBranches} onChange={set('maxBranches')} />
          </Field>
          <Field label="Max staff logins" hint="Empty = unlimited">
            <Input type="number" min={1} value={f.maxEmployees} onChange={set('maxEmployees')} />
          </Field>
          <Field label="Max bills / month" hint="Empty = unlimited">
            <Input type="number" min={1} value={f.maxMonthlySales} onChange={set('maxMonthlySales')} />
          </Field>
                    <Field label="Max POS terminals" hint="Empty = unlimited">
            <Input type="number" min={1} value={f.maxTerminals} onChange={set('maxTerminals')} />
          </Field>
          <div className="sm:col-span-2" />
          <div className="sm:col-span-3">
            <Field label="Description">
              <Input value={f.description} onChange={set('description')} />
            </Field>
          </div>
        </div>
        {f.maxMonthlySales && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800 ring-1 ring-amber-200">
            When a restaurant reaches its monthly bill limit, the POS cannot print more bills until next month or until you move them to a bigger plan.
          </p>
        )}
        <Checkbox label="Available for new subscriptions" checked={active} onChange={setActive} />
      </div>
    </Modal>
  )
}
