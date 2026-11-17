import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { CopyField } from "@/components/CopyField"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useApi } from "@/lib/api"
import type { Invitation, PersonNode } from "@/lib/types"

export function InviteDialog({
  person,
  onOpenChange,
  onChanged,
}: {
  person: PersonNode | null
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const api = useApi()
  const [email, setEmail] = useState("")
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (person) {
      setEmail(person.pending_invite_email ?? person.email ?? "")
      setInvitation(null)
    }
  }, [person])

  if (!person) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      setInvitation(await api.invite(person.tree_id, person.id, email.trim()))
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create the invitation")
    } finally {
      setBusy(false)
    }
  }

  const revoke = async () => {
    setBusy(true)
    try {
      await api.revokeInvite(person.tree_id, person.id)
      toast.success("Invitation revoked")
      onChanged()
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite {person.name}</DialogTitle>
          <DialogDescription>
            When they accept, this person in the tree is linked to their account and they can view the tree.
          </DialogDescription>
        </DialogHeader>

        {invitation ? (
          <div className="grid gap-2">
            <p className="text-sm">
              Invitation created for <span className="font-medium">{invitation.email}</span>. Send them this link — it
              also appears on their dashboard when they sign in with that email.
            </p>
            <CopyField value={invitation.invite_url} label="Invitation link" />
          </div>
        ) : (
          <form id="invite-form" onSubmit={submit} className="grid gap-1.5">
            <Label htmlFor="invite-email">Their email</Label>
            <Input id="invite-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            {person.pending_invite_email && (
              <p className="text-xs text-muted-foreground">
                An invitation to {person.pending_invite_email} is pending. Creating a new one replaces it.
              </p>
            )}
          </form>
        )}

        <DialogFooter>
          {person.pending_invite_email && !invitation && (
            <Button variant="ghost" onClick={revoke} disabled={busy} className="mr-auto">
              Revoke pending
            </Button>
          )}
          {invitation ? (
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          ) : (
            <Button type="submit" form="invite-form" disabled={busy || !email.trim()}>
              {busy ? "Creating…" : "Create invitation"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
