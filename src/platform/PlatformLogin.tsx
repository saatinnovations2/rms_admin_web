import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { usePlatformAuth } from './auth'
import { Button, ErrorBanner, Field, Input } from '../components/ui'

export default function PlatformLogin() {
  const { token, login, expired } = usePlatformAuth()
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [loading, setLoading] = useState(false)
  if (token) return <Navigate to="/platform" replace />

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await login(username.trim(), password)
      navigate('/platform', { replace: true })
    } catch (err) {
      setError(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <img src="/logo.png" alt="Restro Park" className="mx-auto mb-5 size-16 rounded-2xl shadow-sm ring-1 ring-black/5" />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Platform console</h1>
          <p className="mt-1 text-sm text-slate-500">For Restro Park staff only</p>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          {expired && !error && (
            <div className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">Your session expired. Please sign in again.</div>
          )}
          {error != null && (
            <div className="mb-4">
              <ErrorBanner error={error} />
            </div>
          )}
          <form onSubmit={submit} className="space-y-4">
            <Field label="Email">
              <Input type="email" autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            </Field>
            <Field label="Password">
              <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" loading={loading} className="w-full bg-slate-900 py-2.5 hover:bg-slate-800">
              Sign in
            </Button>
          </form>
        </div>
        <p className="mt-6 text-center text-xs text-slate-400">
          Restaurant admins sign in at <a href="/login" className="underline">the admin panel</a>.
        </p>
      </div>
    </div>
  )
}
