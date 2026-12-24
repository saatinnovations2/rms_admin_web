import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power } from 'lucide-react'
import { api } from '../lib/api'
import { normalizeUser, USER_TYPES, type Role, type User, type UserType } from '../lib/types'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'
import { useOrganization } from './Dashboard'

const TYPE_LABEL: Record<string, string> = { ADMIN: 'Admin', WAITER: 'Waiter (POS)', KITCHEN_USER: 'Kitchen display', SUPER_ADMIN: 'Super admin' }

export default function Users() {
  const qc = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState<User | 'new' | null>(null)

  const users = useQuery({
    queryKey: ['users'],
    queryFn: async () => (await api<Record<string, unknown>[]>('/users/all')).map(normalizeUser),
  })
  const toggle = useMutation({
    mutationFn: (u: User) => api(`/users/${u.isActive ? 'deactivate' : 'reactivate'}/${u.id}`),
    onSuccess: (_, u) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      toast(`${u.fullName || u.username} ${u.isActive ? 'deactivated — they can no longer log in' : 'reactivated'}`)
    },
    onError: (e) => toast(e.message, 'error'),
  })

  return (
    <>
      <PageHeader
        title="Users"
        description="Staff who can log in to the admin panel, POS or kitchen display."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> Add user
          </Button>
        }
      />
      <Card>
        {users.isLoading ? (
          <Spinner />
        ) : users.error ? (
          <div className="p-4">
            <ErrorBanner error={users.error} onRetry={() => users.refetch()} />
          </div>
        ) : (users.data ?? []).length === 0 ? (
          <EmptyState title="No users yet" />
        ) : (
          <Table
            head={
              <>
                <Th>Name</Th>
                <Th>Email / login</Th>
                <Th>Type</Th>
                <Th>Roles</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </>
            }
          >
            {users.data!.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/60">
                <Td className="font-medium text-slate-900">{u.fullName || '—'}</Td>
                <Td>{u.username}</Td>
                <Td>{TYPE_LABEL[u.type] ?? u.type}</Td>
                <Td>
                  <div className="flex flex-wrap gap-1">
                    {u.roles.map((r) => (
                      <Badge key={r} tone="blue">
                        {r}
                      </Badge>
                    ))}
                  </div>
                </Td>
                <Td>{u.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="red">Deactivated</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" onClick={() => setEditing(u)} aria-label={`Edit ${u.username}`} title="Edit">
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => toggle.mutate(u)}
                      aria-label={u.isActive ? `Deactivate ${u.username}` : `Reactivate ${u.username}`}
                      title={u.isActive ? 'Deactivate' : 'Reactivate'}
                    >
                      <Power className={`size-4 ${u.isActive ? 'text-emerald-600' : ''}`} />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && (
        <UserForm
          user={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            qc.invalidateQueries({ queryKey: ['users'] })
            setEditing(null)
            toast(msg)
          }}
        />
      )}
    </>
  )
}

function UserForm({ user, onClose, onSaved }: { user: User | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const org = useOrganization()
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => api<Role[]>('/roles/all') })
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [email, setEmail] = useState(user?.email || user?.username || '')
  const [password, setPassword] = useState('')
  const [type, setType] = useState<UserType>((user?.type as UserType) ?? 'WAITER')
  const [role, setRole] = useState(user?.roles[0] ?? '')
  const [touched, setTouched] = useState(false)

  const errors = {
    fullName: !user && !fullName.trim() ? 'Full name is required' : undefined,
    email: !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a valid email' : undefined,
    // Same rule as the server: 8+ characters with a letter and a number
    password: !user && (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) ? 'At least 8 characters, with a letter and a number' : undefined,
  }
  const valid = !errors.fullName && !errors.email && !errors.password

  const save = useMutation({
    mutationFn: () =>
      user
        ? api(`/users/update/${user.id}`, {
            method: 'PUT',
            body: { username: email, email, type, roles: role ? [role] : undefined },
          })
        : api('/users/create', {
            method: 'POST',
            body: {
              fullName,
              email,
              password,
              userType: type,
              organizationId: org.data?.id,
              roles: role ? [role] : [],
            },
          }),
    onSuccess: () => onSaved(user ? 'User updated' : `${fullName} added`),
  })

  return (
    <Modal
      open
      title={user ? `Edit ${user.fullName || user.username}` : 'Add user'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onClick={() => {
              setTouched(true)
              if (valid) save.mutate()
            }}
          >
            {user ? 'Save changes' : 'Add user'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        {!user && (
          <Field label="Full name" error={touched ? errors.fullName : undefined}>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} autoFocus />
          </Field>
        )}
        <Field label="Email" hint="Used as the login name" error={touched ? errors.email : undefined}>
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        {!user && (
          <Field label="Password" error={touched ? errors.password : undefined}>
            <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-4">
          <Field label="User type" hint="Decides which app they can log in to">
            <Select value={type} onChange={(e) => setType(e.target.value as UserType)}>
              {USER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Role">
            <Select value={role} onChange={(e) => setRole(e.target.value)} disabled={roles.isLoading}>
              <option value="">No role</option>
              {(roles.data ?? []).map((r) => (
                <option key={r.id} value={r.name}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
    </Modal>
  )
}
