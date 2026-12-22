import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { describeRate, type LoyaltySettings } from '../lib/loyalty'
import { Button, ErrorBanner, Field, Input, Modal } from './ui'
import { useToast } from './toast'

/** The restaurant's loyalty rules: how points are earned, what they are worth, and limits on using them. */
export function LoyaltySettingsModal({ initial, onClose }: { initial: LoyaltySettings; onClose: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [enabled, setEnabled] = useState(initial.enabled)
  const [spend, setSpend] = useState(String(initial.spendPerPoint))
  const [value, setValue] = useState(String(initial.pointValue))
  const [minPts, setMinPts] = useState(String(initial.minRedeemPoints))
  const [maxPct, setMaxPct] = useState(String(initial.maxRedeemPercent))
  const draft: LoyaltySettings = {
    enabled,
    spendPerPoint: Number(spend),
    pointValue: Number(value),
    minRedeemPoints: Math.floor(Number(minPts)),
    maxRedeemPercent: Math.floor(Number(maxPct)),
  }
  const bad =
    !(draft.spendPerPoint > 0) ? 'Enter the rupees spent per point'
    : !(draft.pointValue > 0) ? 'Enter what 1 point is worth'
    : !(draft.minRedeemPoints >= 0) ? 'Minimum points can’t be negative'
    : !(draft.maxRedeemPercent >= 1 && draft.maxRedeemPercent <= 100) ? 'Points can pay 1% to 100% of a bill'
    : null
  const save = useMutation({
    mutationFn: () => api<LoyaltySettings>('/loyalty/settings', { method: 'PUT', body: draft }),
    onSuccess: (s) => {
      qc.setQueryData(['loyalty-settings'], s)
      toast(s.enabled ? 'Loyalty points are on' : 'Loyalty points are off')
      onClose()
    },
  })
  const example = draft.spendPerPoint > 0 && draft.pointValue > 0
    ? `A Rs 2,500 bill earns ${Math.floor(2500 / draft.spendPerPoint)} points, worth Rs ${(Math.floor(2500 / draft.spendPerPoint) * draft.pointValue).toFixed(2)} on a later bill.`
    : ''
  return (
    <Modal
      open
      title="Loyalty points"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={!!bad} onClick={() => save.mutate()}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <label className="flex items-center gap-3 rounded-lg p-3 ring-1 ring-slate-200">
          <input type="checkbox" className="size-4 accent-brand-600" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span>
            <span className="block text-sm font-medium text-slate-900">Customers earn and use points</span>
            <span className="block text-xs text-slate-500">Points are given on every bill with a customer chosen (not complimentary bills).</span>
          </span>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Rs spent for 1 point" hint="e.g. 100 → 1 point per Rs 100">
            <Input type="number" min="1" step="1" value={spend} onChange={(e) => setSpend(e.target.value)} />
          </Field>
          <Field label="1 point is worth (Rs)" hint="Discount when points are used">
            <Input type="number" min="0.01" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <Field label="Minimum points to use" hint="0 = any amount">
            <Input type="number" min="0" step="1" value={minPts} onChange={(e) => setMinPts(e.target.value)} />
          </Field>
          <Field label="Points can pay up to (% of bill)">
            <Input type="number" min="1" max="100" step="1" value={maxPct} onChange={(e) => setMaxPct(e.target.value)} />
          </Field>
        </div>
        {bad ? (
          <p className="text-sm text-red-700">{bad}</p>
        ) : (
          <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            {describeRate(draft)}. {example}
          </p>
        )}
      </div>
    </Modal>
  )
}
