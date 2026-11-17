import { useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Globe, MoreVertical, Pencil, Plus, Share2, Trash2 } from "lucide-react"
import { useCallback, useRef, useState, type FormEvent } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"

import { FullPageMessage, Header } from "@/components/AppLayout"
import { FamilyTreeChart, type NodeAction } from "@/components/tree/FamilyTreeChart"
import { InviteDialog } from "@/components/tree/InviteDialog"
import { emptyNode, NodeFormDialog, type NodeFormValues } from "@/components/tree/NodeFormDialog"
import { PersonDetailsDialog } from "@/components/tree/PersonDetailsDialog"
import { ShareDialog } from "@/components/tree/ShareDialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useApi } from "@/lib/api"
import type { NodeInput, PersonNode, Tree } from "@/lib/types"

interface FormState {
  title: string
  description?: string
  initial: NodeInput
  editing: PersonNode | null
  /** Runs after a new person is created, e.g. to attach them as someone's parent. */
  afterCreate?: (created: PersonNode) => Promise<unknown>
}

function toInput(p: PersonNode): NodeInput {
  return {
    name: p.name,
    age: p.age,
    email: p.email,
    gender: p.gender,
    social_links: p.social_links,
    parent_ids: p.parent_ids,
    spouse_ids: p.spouse_ids,
  }
}

function EditTreeDialog({ tree, open, onOpenChange }: { tree: Tree; open: boolean; onOpenChange: (o: boolean) => void }) {
  const api = useApi()
  const qc = useQueryClient()
  const [name, setName] = useState(tree.name)
  const [description, setDescription] = useState(tree.description ?? "")
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await api.updateTree(tree.id, { name: name.trim(), description: description.trim() || null })
      qc.invalidateQueries({ queryKey: ["tree", tree.id] })
      qc.invalidateQueries({ queryKey: ["trees"] })
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save")
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Edit tree</DialogTitle>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="edit-tree-name">Name</Label>
            <Input id="edit-tree-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="edit-tree-desc">Description</Label>
            <Textarea id="edit-tree-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!name.trim()}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onConfirm,
  onOpenChange,
}: {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => Promise<void>
  onOpenChange: (o: boolean) => void
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                await onConfirm()
                onOpenChange(false)
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Something went wrong")
              } finally {
                setBusy(false)
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TreePage() {
  const { treeId = "" } = useParams()
  const api = useApi()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data, isLoading, error } = useQuery({ queryKey: ["tree", treeId], queryFn: () => api.tree(treeId) })

  const [form, setForm] = useState<FormState | null>(null)
  const [invitePerson, setInvitePerson] = useState<PersonNode | null>(null)
  const [detailsPerson, setDetailsPerson] = useState<PersonNode | null>(null)
  const [deletePerson, setDeletePerson] = useState<PersonNode | null>(null)
  const [sharing, setSharing] = useState(false)
  const [editingTree, setEditingTree] = useState(false)
  const [deletingTree, setDeletingTree] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const photoTarget = useRef<PersonNode | null>(null)

  const refresh = useCallback(() => {
    qc.invalidateQueries({ queryKey: ["tree", treeId] })
    qc.invalidateQueries({ queryKey: ["trees"] })
  }, [qc, treeId])

  const editable = data?.tree.role === "owner"
  const people = data?.nodes ?? []

  const onAction = useCallback(
    (action: NodeAction, p: PersonNode) => {
      switch (action) {
        case "edit":
          setForm({ title: `Edit ${p.name}`, initial: toInput(p), editing: p })
          break
        case "add-child": {
          const otherParent = p.spouse_ids.length === 1 ? p.spouse_ids : []
          setForm({
            title: `Add a child of ${p.name}`,
            initial: { ...emptyNode, parent_ids: [p.id, ...otherParent] },
            editing: null,
          })
          break
        }
        case "add-spouse":
          setForm({
            title: `Add a spouse of ${p.name}`,
            initial: { ...emptyNode, spouse_ids: [p.id] },
            editing: null,
          })
          break
        case "add-parent":
          setForm({
            title: `Add a parent of ${p.name}`,
            // An existing single parent is most likely the new parent's partner.
            initial: { ...emptyNode, spouse_ids: p.parent_ids.slice(0, 1) },
            editing: null,
            afterCreate: (created) => api.updateNode(treeId, p.id, { parent_ids: [...p.parent_ids, created.id] }),
          })
          break
        case "photo":
          photoTarget.current = p
          photoInput.current?.click()
          break
        case "invite":
          setInvitePerson(p)
          break
        case "delete":
          setDeletePerson(p)
          break
      }
    },
    [api, treeId],
  )

  const submitForm = async ({ input, photo }: NodeFormValues) => {
    if (!form) return
    let saved: PersonNode
    if (form.editing) {
      saved = await api.updateNode(treeId, form.editing.id, input)
    } else {
      saved = await api.createNode(treeId, input)
      await form.afterCreate?.(saved)
    }
    if (photo) {
      try {
        await api.uploadNodePhoto(treeId, saved.id, photo)
      } catch (err) {
        toast.error(`Saved, but the photo upload failed: ${err instanceof Error ? err.message : ""}`)
      }
    }
    refresh()
    toast.success(form.editing ? "Changes saved" : `${saved.name} added`)
  }

  const onPhotoChosen = async (file: File | undefined) => {
    const target = photoTarget.current
    if (!file || !target) return
    try {
      await api.uploadNodePhoto(treeId, target.id, file)
      refresh()
      toast.success("Photo updated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      if (photoInput.current) photoInput.current.value = ""
    }
  }

  if (isLoading) return <FullPageMessage>Loading tree…</FullPageMessage>
  if (error || !data)
    return (
      <>
        <Header />
        <FullPageMessage>
          <div className="grid gap-3">
            <p>{error?.message ?? "Tree not found"}</p>
            <Button variant="outline" nativeButton={false} render={<Link to="/" />}>
              Back to your trees
            </Button>
          </div>
        </FullPageMessage>
      </>
    )

  const { tree } = data

  return (
    <div className="flex h-svh flex-col">
      <Header />
      <div className="border-b">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-3">
          <Button variant="ghost" size="icon-sm" nativeButton={false} render={<Link to="/" aria-label="Back to trees" />}>
            <ArrowLeft />
          </Button>
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 truncate text-lg font-semibold">
              {tree.name}
              {tree.is_public && (
                <Badge variant="outline">
                  <Globe /> Public
                </Badge>
              )}
              {!editable && <Badge variant="secondary">View only</Badge>}
            </h1>
            {tree.description && <p className="truncate text-sm text-muted-foreground">{tree.description}</p>}
          </div>
          {editable && (
            <>
              <Button variant="outline" onClick={() => setSharing(true)}>
                <Share2 /> Share
              </Button>
              <Button onClick={() => setForm({ title: "Add a person", initial: emptyNode, editing: null })}>
                <Plus /> Add person
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button variant="ghost" size="icon" aria-label="Tree settings">
                      <MoreVertical />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setEditingTree(true)}>
                    <Pencil /> Rename / describe
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setDeletingTree(true)}>
                    <Trash2 /> Delete tree
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          )}
        </div>
      </div>

      <main className="relative flex-1 bg-muted/30">
        {people.length === 0 ? (
          <FullPageMessage>
            <div className="grid gap-3">
              <p>This tree is empty.</p>
              {editable && (
                <Button onClick={() => setForm({ title: "Add the first person", initial: emptyNode, editing: null })}>
                  <Plus /> Add the first person
                </Button>
              )}
            </div>
          </FullPageMessage>
        ) : (
          <FamilyTreeChart
            people={people}
            editable={editable}
            onAction={onAction}
            onSelect={(p) => (editable ? onAction("edit", p) : setDetailsPerson(p))}
          />
        )}
      </main>

      <input
        ref={photoInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => onPhotoChosen(e.target.files?.[0])}
      />

      <NodeFormDialog
        open={form !== null}
        onOpenChange={(o) => !o && setForm(null)}
        title={form?.title ?? ""}
        description={form?.description}
        initial={form?.initial ?? emptyNode}
        editing={form?.editing ?? null}
        people={people}
        onSubmit={submitForm}
      />
      <InviteDialog person={invitePerson} onOpenChange={(o) => !o && setInvitePerson(null)} onChanged={refresh} />
      <PersonDetailsDialog person={detailsPerson} people={people} onOpenChange={(o) => !o && setDetailsPerson(null)} />
      <ShareDialog tree={tree} open={sharing} onOpenChange={setSharing} onChanged={refresh} />
      {editingTree && <EditTreeDialog tree={tree} open onOpenChange={setEditingTree} />}
      <ConfirmDialog
        open={deletePerson !== null}
        onOpenChange={(o) => !o && setDeletePerson(null)}
        title={`Remove ${deletePerson?.name}?`}
        description="They will be removed from the tree along with their parent and spouse links. Their children stay in the tree."
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!deletePerson) return
          await api.deleteNode(treeId, deletePerson.id)
          refresh()
        }}
      />
      <ConfirmDialog
        open={deletingTree}
        onOpenChange={setDeletingTree}
        title={`Delete ${tree.name}?`}
        description="This permanently deletes the tree, everyone in it, their photos and any public link. This cannot be undone."
        confirmLabel="Delete tree"
        onConfirm={async () => {
          await api.deleteTree(treeId)
          qc.invalidateQueries({ queryKey: ["trees"] })
          navigate("/")
        }}
      />
    </div>
  )
}
