import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../lib/api'
import { Button, Card, ErrorBanner, Field, Input, PageHeader } from '../components/ui'
import { useToast } from '../components/toast'
import { usePlatformAuth } from './auth'

export default function Account() {
  const { name } = usePlatformAuth()
  const toast = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const change = useMutation({
    mutationFn: () => api('/platform/me/password', { method: 'POST', body: { currentPassword: current, newPassword: next } }),
    onSuccess: () => {
      setCurrent('')
      setNext('')
      setRepeat('')
      toast('Password changed')
    },
  })
  const mismatch = repeat !== '' && repeat !== next
  return (
    <>
      <PageHeader title="My account" description={`Signed in as ${name}`} />
      <Card className="max-w-md p-6">
        <h2 className="mb-4 font-semibold text-slate-900">Change password</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (next.length >= 8 && !mismatch) change.mutate()
          }}
          className="space-y-4"
        >
          {change.error && <ErrorBanner error={change.error} />}
          <Field label="Current password">
            <Input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </Field>
          <Field label="New password" hint="At least 8 characters" error={next && next.length < 8 ? 'At least 8 characters' : undefined}>
            <Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
          </Field>
          <Field label="Repeat new password" error={mismatch ? "Passwords don't match" : undefined}>
            <Input type="password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
          </Field>
          <Button type="submit" loading={change.isPending} disabled={!current || next.length < 8 || mismatch || !repeat}>
            Change password
          </Button>
        </form>
      </Card>
    </>
  )
}
