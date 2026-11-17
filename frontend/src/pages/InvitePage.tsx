import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { FullPageMessage, Header, useMe } from "@/components/AppLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { useApi } from "@/lib/api"

export function InvitePage() {
  const { token = "" } = useParams()
  const api = useApi()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const [busy, setBusy] = useState(false)
  const { data: inv, isLoading, error } = useQuery({ queryKey: ["invitation", token], queryFn: () => api.invitation(token) })

  const act = async (accept: boolean) => {
    setBusy(true)
    try {
      if (accept) {
        await api.acceptInvitation(token)
        toast.success(`You joined ${inv?.tree_name}`)
      } else {
        await api.declineInvitation(token)
        toast("Invitation declined")
      }
      qc.invalidateQueries({ queryKey: ["invitations"] })
      qc.invalidateQueries({ queryKey: ["trees"] })
      navigate(accept && inv ? `/trees/${inv.tree_id}` : "/")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong")
    } finally {
      setBusy(false)
    }
  }

  const wrongEmail = inv && me?.email && me.email.toLowerCase() !== inv.email

  return (
    <>
      <Header />
      {isLoading ? (
        <FullPageMessage>Loading invitation…</FullPageMessage>
      ) : error || !inv ? (
        <FullPageMessage>{error?.message ?? "Invitation not found"}</FullPageMessage>
      ) : (
        <main className="mx-auto max-w-md px-4 py-12">
          <Card>
            <CardHeader>
              <CardTitle>Join {inv.tree_name}</CardTitle>
              <CardDescription>
                {inv.invited_by_name} invited you to be <span className="font-medium text-foreground">{inv.node_name}</span>{" "}
                in their family tree. Accepting links that person to your profile and lets you view the tree.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm">
              {inv.status !== "pending" ? (
                <p className="text-muted-foreground">This invitation is {inv.status}.</p>
              ) : new Date(inv.expires_at) < new Date() ? (
                <p className="text-muted-foreground">This invitation has expired. Ask {inv.invited_by_name} for a new one.</p>
              ) : wrongEmail ? (
                <p className="text-destructive">
                  This invitation was sent to {inv.email}, but you're signed in as {me?.email}. Sign in with the invited
                  email to accept it.
                </p>
              ) : (
                <p className="text-muted-foreground">Sent to {inv.email}.</p>
              )}
            </CardContent>
            {inv.status === "pending" && !wrongEmail && (
              <CardFooter className="justify-end gap-2">
                <Button variant="outline" disabled={busy} onClick={() => act(false)}>
                  Decline
                </Button>
                <Button disabled={busy} onClick={() => act(true)}>
                  Accept invitation
                </Button>
              </CardFooter>
            )}
          </Card>
        </main>
      )}
    </>
  )
}
