import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Globe, MailOpen, Plus, Users } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { Header } from "@/components/AppLayout"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { useApi } from "@/lib/api"

function CreateTreeDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const api = useApi()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const create = useMutation({
    mutationFn: () => api.createTree({ name: name.trim(), description: description.trim() || null }),
    onSuccess: (tree) => {
      qc.invalidateQueries({ queryKey: ["trees"] })
      navigate(`/trees/${tree.id}`)
    },
    onError: (err) => toast.error(err.message),
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    create.mutate()
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New family tree</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="tree-name">Name</Label>
            <Input
              id="tree-name"
              required
              placeholder="The Nguyen family"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tree-desc">Description</Label>
            <Textarea id="tree-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim() || create.isPending}>
              Create tree
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Invitations() {
  const api = useApi()
  const { data } = useQuery({ queryKey: ["invitations"], queryFn: api.invitations })
  if (!data?.length) return null
  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-medium text-muted-foreground">Invitations for you</h2>
      {data.map((inv) => (
        <Card key={inv.id} size="sm" className="flex-row items-center gap-3 px-4">
          <MailOpen className="size-5 shrink-0 text-primary" />
          <p className="flex-1 text-sm">
            <span className="font-medium">{inv.invited_by_name}</span> invited you to join{" "}
            <span className="font-medium">{inv.tree_name}</span> as {inv.node_name}.
          </p>
          <Button size="sm" nativeButton={false} render={<Link to={`/invite/${inv.token}`} />}>
            Review
          </Button>
        </Card>
      ))}
    </section>
  )
}

export function DashboardPage() {
  const api = useApi()
  const [creating, setCreating] = useState(false)
  const { data: trees, isLoading, error } = useQuery({ queryKey: ["trees"], queryFn: api.trees })

  return (
    <>
      <Header />
      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Your family trees</h1>
            <p className="text-sm text-muted-foreground">Trees you created and trees you've been invited into.</p>
          </div>
          <Button onClick={() => setCreating(true)}>
            <Plus /> New tree
          </Button>
        </div>

        <Invitations />

        {error && <p className="text-destructive">{error.message}</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading && [0, 1, 2].map((i) => <Skeleton key={i} className="h-36 rounded-xl" />)}
          {trees?.map((t) => (
            <Link key={t.id} to={`/trees/${t.id}`} className="rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50">
              <Card className="h-full transition-shadow hover:shadow-md">
                <CardHeader>
                  <CardTitle className="truncate">{t.name}</CardTitle>
                  <CardDescription className="line-clamp-2 min-h-10">{t.description || "No description"}</CardDescription>
                </CardHeader>
                <CardFooter className="gap-2 text-xs text-muted-foreground">
                  <Users className="size-3.5" /> {t.node_count} {t.node_count === 1 ? "person" : "people"}
                  <span className="flex-1" />
                  {t.is_public && (
                    <Badge variant="outline">
                      <Globe /> Public
                    </Badge>
                  )}
                  <Badge variant={t.role === "owner" ? "default" : "secondary"}>
                    {t.role === "owner" ? "Owner" : "Member"}
                  </Badge>
                </CardFooter>
              </Card>
            </Link>
          ))}
        </div>
        {trees?.length === 0 && (
          <div className="grid place-items-center gap-3 rounded-xl border border-dashed p-12 text-center">
            <p className="text-muted-foreground">You don't have any family trees yet.</p>
            <Button onClick={() => setCreating(true)}>
              <Plus /> Create your first tree
            </Button>
          </div>
        )}
      </main>
      <CreateTreeDialog open={creating} onOpenChange={setCreating} />
    </>
  )
}
