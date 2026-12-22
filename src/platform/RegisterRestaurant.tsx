import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, Copy, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { formatMoney } from '../lib/format'
import { Button, Card, ErrorBanner, Field, Input, PageHeader, Spinner } from '../components/ui'
import { useToast } from '../components/toast'
import type { Plan, RestaurantDetail } from './types'
import { generatePassword, limitText } from './common'

const empty = {
  name: '',
  panNumber: '',
  contactNumber: '',
  email: '',
  address: '',
  fiscalYearStart: '',
  fiscalYearEnd: '',
  adminFullName: '',
  adminEmail: '',
  adminPassword: generatePassword(),
}

export default function RegisterRestaurant() {
  const qc = useQueryClient()
  const toast = useToast()
  const plans = useQuery({ queryKey: ['platform', 'plans'], queryFn: () => api<Plan[]>('/platform/plans') })
  const [f, setF] = useState(empty)
  const [planId, setPlanId] = useState<number | null>(null)
  const [touched, setTouched] = useState(false)
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const activePlans = (plans.data ?? []).filter((p) => p.active)
  const chosenPlan = planId ?? activePlans[0]?.id ?? null

  const errors = {
    name: !f.name.trim() ? 'Required' : undefined,
    adminFullName: !f.adminFullName.trim() ? 'Required' : undefined,
    adminEmail: !/^\S+@\S+\.\S+$/.test(f.adminEmail.trim()) ? 'Enter a valid email' : undefined,
    adminPassword: f.adminPassword.length < 8 ? 'At least 8 characters' : undefined,
    plan: chosenPlan == null ? 'Create a plan first' : undefined,
  }
  const valid = Object.values(errors).every((e) => !e)

  const register = useMutation({
    mutationFn: () => api<RestaurantDetail>('/platform/restaurants', { method: 'POST', body: { ...f, planId: chosenPlan } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['platform'] })
    },
  })

  if (register.data) {
    const r = register.data.restaurant
    const text = `Restro Park admin login for ${r.name}\nAdmin panel: ${window.location.origin}/login\nEmail: ${f.adminEmail.trim().toLowerCase()}\nPassword: ${f.adminPassword}\nPlease change the password after your first login.`
    return (
      <div className="mx-auto max-w-xl">
        <Card className="p-8 text-center">
          <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
          <h1 className="mt-4 text-xl font-semibold text-slate-900">{r.name} is registered</h1>
          <p className="mt-1 text-sm text-slate-500">
            {r.planName} plan until {new Date(r.subscriptionEnd + 'Z').toLocaleDateString('en-GB', { dateStyle: 'medium' })}. Share these login details with the owner:
          </p>
          <pre className="mt-6 rounded-lg bg-slate-50 p-4 text-left text-sm whitespace-pre-wrap text-slate-800 ring-1 ring-slate-200">{text}</pre>
          <p className="mt-2 text-xs text-slate-500">This password is shown only once. You can reset it later from the restaurant page.</p>
          <div className="mt-6 flex justify-center gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                navigator.clipboard.writeText(text)
                toast('Login details copied')
              }}
            >
              <Copy className="size-4" /> Copy details
            </Button>
            <Link to={`/platform/restaurants/${r.id}`}>
              <Button>Open restaurant</Button>
            </Link>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <>
      <Link to="/platform/restaurants" className="mb-4 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4" /> Restaurants
      </Link>
      <PageHeader title="Register a restaurant" description="Creates the restaurant, starts its plan and creates the owner's admin login." />
      <form
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (valid) register.mutate()
        }}
        className="space-y-6"
      >
        {register.error && <ErrorBanner error={register.error} />}
        <Section title="Restaurant" description="Printed on bills. Can be changed later.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Restaurant name" error={touched ? errors.name : undefined}>
              <Input value={f.name} onChange={set('name')} autoFocus />
            </Field>
            <Field label="PAN / VAT number">
              <Input value={f.panNumber} onChange={set('panNumber')} />
            </Field>
            <Field label="Phone">
              <Input type="tel" value={f.contactNumber} onChange={set('contactNumber')} />
            </Field>
            <Field label="Business email">
              <Input type="email" value={f.email} onChange={set('email')} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address">
                <Input value={f.address} onChange={set('address')} />
              </Field>
            </div>
            <Field label="Fiscal year starts" hint="e.g. 2083-04-01 (optional)">
              <Input value={f.fiscalYearStart} onChange={set('fiscalYearStart')} />
            </Field>
            <Field label="Fiscal year ends" hint="e.g. 2084-03-31 (optional)">
              <Input value={f.fiscalYearEnd} onChange={set('fiscalYearEnd')} />
            </Field>
          </div>
        </Section>

        <Section title="Plan" description="The subscription starts today.">
          {plans.isLoading ? (
            <Spinner />
          ) : activePlans.length === 0 ? (
            <p className="text-sm text-slate-600">
              No plans yet.{' '}
              <Link to="/platform/plans" className="font-medium text-brand-700 underline">
                Create a plan
              </Link>{' '}
              first.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {activePlans.map((p) => (
                <label
                  key={p.id}
                  className={`cursor-pointer rounded-xl p-4 ring-1 transition ${chosenPlan === p.id ? 'bg-brand-50 ring-2 ring-brand-600' : 'ring-slate-200 hover:ring-slate-300'}`}
                >
                  <input type="radio" name="plan" className="sr-only" checked={chosenPlan === p.id} onChange={() => setPlanId(p.id)} />
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-slate-900">{p.name}</span>
                    <span className="text-sm font-medium text-slate-700">{Number(p.price) === 0 ? 'Free' : formatMoney(p.price)}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {p.durationInDays} days · {limitText(p.maxBranches)} branches · {limitText(p.maxEmployees)} staff · {limitText(p.maxTerminals)} terminals
                  </div>
                </label>
              ))}
            </div>
          )}
        </Section>

        <Section title="Owner's admin login" description="They use this to sign in to the admin panel and set up branches, menu and staff.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" error={touched ? errors.adminFullName : undefined}>
              <Input value={f.adminFullName} onChange={set('adminFullName')} />
            </Field>
            <Field label="Email (login)" error={touched ? errors.adminEmail : undefined}>
              <Input type="email" value={f.adminEmail} onChange={set('adminEmail')} />
            </Field>
            <Field label="Temporary password" error={touched ? errors.adminPassword : undefined} hint="Shown once after registering so you can share it.">
              <div className="flex gap-2">
                <Input value={f.adminPassword} onChange={set('adminPassword')} className="font-mono" />
                <Button type="button" variant="secondary" onClick={() => setF({ ...f, adminPassword: generatePassword() })} aria-label="Generate a new password" title="Generate">
                  <RefreshCw className="size-4" />
                </Button>
              </div>
            </Field>
          </div>
        </Section>

        <div className="flex justify-end gap-2">
          <Link to="/platform/restaurants">
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </Link>
          <Button type="submit" loading={register.isPending}>
            Register restaurant
          </Button>
        </div>
      </form>
    </>
  )
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <p className="mb-4 text-sm text-slate-500">{description}</p>
      {children}
    </Card>
  )
}
