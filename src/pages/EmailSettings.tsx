import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Power } from 'lucide-react'
import { api } from '../lib/api'
import { normalizeEmail, type EmailRecipient } from '../lib/types'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Spinner, Table, Td, Th } from '../components/ui'
import { useToast } from '../components/toast'

export default function EmailSettings() {
  const qc = useQueryClient()
  const toast = useToast()
  const [editing, setEditing] = useState<EmailRecipient | 'new' | null>(null)
  const emails = useQuery({
    queryKey: ['emails'],
    queryFn: async () => (await api<Record<string, unknown>[]>('/emails')).map(normalizeEmail),
  })
  const toggle = useMutation({
    mutationFn: (e: EmailRecipient) => api(`/emails/active-deactive/${e.id}`),
    onSuccess: (_, e) => {
      qc.invalidateQueries({ queryKey: ['emails'] })
      toast(`${e.emailAddress} ${e.isActive ? 'turned off' : 'turned on'}`)
    },
    onError: (err) => toast(err.message, 'error'),
  })
  const groups = [...new Set((emails.data ?? []).map((e) => e.groupName).filter(Boolean))]

  return (
    <>
      <PageHeader
        title="Email recipients"
        description="People who receive report emails from the system. Turned-off addresses get nothing."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> Add recipient
          </Button>
        }
      />
      <Card>
        {emails.isLoading ? (
          <Spinner />
        ) : emails.error ? (
          <div className="p-4">
            <ErrorBanner error={emails.error} onRetry={() => emails.refetch()} />
          </div>
        ) : (emails.data ?? []).length === 0 ? (
          <EmptyState title="No recipients yet" />
        ) : (
          <Table
            head={
              <>
                <Th>Name</Th>
                <Th>Email</Th>
                <Th>Group</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </>
            }
          >
            {emails.data!.map((e) => (
              <tr key={e.id} className="hover:bg-slate-50/60">
                <Td className="font-medium text-slate-900">{e.name || '—'}</Td>
                <Td>{e.emailAddress}</Td>
                <Td>{e.groupName ? <Badge>{e.groupName}</Badge> : '—'}</Td>
                <Td>{e.isActive ? <Badge tone="green">Receiving</Badge> : <Badge tone="slate">Off</Badge>}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" onClick={() => setEditing(e)} aria-label={`Edit ${e.emailAddress}`} title="Edit">
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" onClick={() => toggle.mutate(e)} aria-label={e.isActive ? `Turn off ${e.emailAddress}` : `Turn on ${e.emailAddress}`} title={e.isActive ? 'Turn off' : 'Turn on'}>
                      <Power className={`size-4 ${e.isActive ? 'text-emerald-600' : ''}`} />
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {editing && (
        <EmailForm
          recipient={editing === 'new' ? null : editing}
          groups={groups}
          onClose={() => setEditing(null)}
          onSaved={(msg) => {
            qc.invalidateQueries({ queryKey: ['emails'] })
            setEditing(null)
            toast(msg)
          }}
        />
      )}
    </>
  )
}

function EmailForm({
  recipient,
  groups,
  onClose,
  onSaved,
}: {
  recipient: EmailRecipient | null
  groups: string[]
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const [name, setName] = useState(recipient?.name ?? '')
  const [emailAddress, setEmailAddress] = useState(recipient?.emailAddress ?? '')
  const [groupName, setGroupName] = useState(recipient?.groupName ?? '')
  const [touched, setTouched] = useState(false)
  const valid = /^\S+@\S+\.\S+$/.test(emailAddress.trim())
  const save = useMutation({
    mutationFn: () => {
      const active = recipient?.isActive ?? true
      // The backend reads "active"; "isActive" is sent too for older versions
      const body = { name: name.trim(), emailAddress: emailAddress.trim(), groupName: groupName.trim(), active, isActive: active }
      return recipient ? api(`/emails/update/${recipient.id}`, { method: 'PUT', body }) : api('/emails', { method: 'POST', body })
    },
    onSuccess: () => onSaved(recipient ? 'Recipient updated' : `${emailAddress} added`),
  })
  return (
    <Modal
      open
      title={recipient ? 'Edit recipient' : 'Add recipient'}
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
            {recipient ? 'Save changes' : 'Add recipient'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {save.error && <ErrorBanner error={save.error} />}
        <Field label="Email" error={touched && !valid ? 'Enter a valid email' : undefined}>
          <Input type="email" value={emailAddress} onChange={(e) => setEmailAddress(e.target.value)} autoFocus />
        </Field>
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Group" hint="Optional label, e.g. Owners, Accounts">
          <Input list="email-groups" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
          <datalist id="email-groups">
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
      </div>
    </Modal>
  )
}
