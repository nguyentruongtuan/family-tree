import { Plus, X } from "lucide-react"
import { useEffect, useMemo, useState, type FormEvent } from "react"

import { PersonAvatar } from "@/components/PersonAvatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Gender, NodeInput, PersonNode, SocialLink } from "@/lib/types"

export const emptyNode: NodeInput = {
  name: "",
  age: null,
  email: null,
  gender: null,
  social_links: [],
  parent_ids: [],
  spouse_ids: [],
}

export const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"

export interface NodeFormValues {
  input: NodeInput
  photo: File | null
}

export function NodeFormDialog({
  open,
  onOpenChange,
  title,
  description,
  initial,
  editing,
  people,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  initial: NodeInput
  /** The person being edited, or null when creating. */
  editing: PersonNode | null
  people: PersonNode[]
  onSubmit: (values: NodeFormValues) => Promise<void>
}) {
  const [form, setForm] = useState<NodeInput>(initial)
  const [photo, setPhoto] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setForm(initial)
      setPhoto(null)
      setError(null)
    }
  }, [open, initial])

  const others = people.filter((p) => p.id !== editing?.id)
  const set = <K extends keyof NodeInput>(key: K, value: NodeInput[K]) => setForm((f) => ({ ...f, [key]: value }))

  const setParent = (index: 0 | 1, id: string) => {
    const next = [...form.parent_ids]
    next[index] = id
    set("parent_ids", next.filter(Boolean).filter((v, i, a) => a.indexOf(v) === i))
  }

  const setLink = (i: number, patch: Partial<SocialLink>) =>
    set(
      "social_links",
      form.social_links.map((l, j) => (j === i ? { ...l, ...patch } : l)),
    )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await onSubmit({
        input: {
          ...form,
          name: form.name.trim(),
          email: form.email?.trim() || null,
          social_links: form.social_links.filter((l) => l.url.trim()).map((l) => ({
            label: l.label.trim() || "Link",
            url: /^https?:\/\//i.test(l.url.trim()) ? l.url.trim() : `https://${l.url.trim()}`,
          })),
        },
        photo,
      })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save")
    } finally {
      setSubmitting(false)
    }
  }

  const objectUrl = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo])
  useEffect(() => () => void (objectUrl && URL.revokeObjectURL(objectUrl)), [objectUrl])
  const previewUrl = objectUrl ?? editing?.avatar_url

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>

          <div className="flex items-center gap-3">
            <PersonAvatar name={form.name || "New person"} url={previewUrl} className="size-14" />
            <div className="grid gap-1">
              <Label htmlFor="node-photo">Photo</Label>
              <Input
                id="node-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Optional. Without one, the linked member's avatar or a placeholder is shown.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1fr_90px]">
            <div className="grid gap-1.5">
              <Label htmlFor="node-name">Name</Label>
              <Input id="node-name" required value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="node-age">Age</Label>
              <Input
                id="node-age"
                type="number"
                min={0}
                max={150}
                value={form.age ?? ""}
                onChange={(e) => set("age", e.target.value === "" ? null : Number(e.target.value))}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="node-email">Email</Label>
              <Input
                id="node-email"
                type="email"
                value={form.email ?? ""}
                onChange={(e) => set("email", e.target.value || null)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="node-gender">Gender</Label>
              <select
                id="node-gender"
                className={selectClass}
                value={form.gender ?? ""}
                onChange={(e) => set("gender", (e.target.value || null) as Gender | null)}
              >
                <option value="">Not set</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid gap-1.5">
            <div className="flex items-center justify-between">
              <Label>Social links</Label>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => set("social_links", [...form.social_links, { label: "", url: "" }])}
                disabled={form.social_links.length >= 10}
              >
                <Plus /> Add link
              </Button>
            </div>
            {form.social_links.length === 0 && <p className="text-xs text-muted-foreground">No links yet.</p>}
            {form.social_links.map((link, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  className="w-28"
                  placeholder="Facebook"
                  aria-label="Link label"
                  value={link.label}
                  onChange={(e) => setLink(i, { label: e.target.value })}
                />
                <Input
                  placeholder="https://…"
                  aria-label="Link URL"
                  value={link.url}
                  onChange={(e) => setLink(i, { url: e.target.value })}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove link"
                  onClick={() => set("social_links", form.social_links.filter((_, j) => j !== i))}
                >
                  <X />
                </Button>
              </div>
            ))}
          </div>

          {others.length > 0 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                {([0, 1] as const).map((i) => (
                  <div key={i} className="grid gap-1.5">
                    <Label htmlFor={`node-parent-${i}`}>Parent {i + 1}</Label>
                    <select
                      id={`node-parent-${i}`}
                      className={selectClass}
                      value={form.parent_ids[i] ?? ""}
                      disabled={i === 1 && !form.parent_ids[0]}
                      onChange={(e) => setParent(i, e.target.value)}
                    >
                      <option value="">None</option>
                      {others
                        .filter((p) => p.id === form.parent_ids[i] || !form.parent_ids.includes(p.id))
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </div>
                ))}
              </div>

              <fieldset className="grid gap-1.5">
                <legend className="mb-1.5 text-sm font-medium">Spouse / partner</legend>
                <div className="flex max-h-32 flex-wrap gap-x-4 gap-y-1.5 overflow-y-auto">
                  {others
                    .filter((p) => !form.parent_ids.includes(p.id))
                    .map((p) => (
                      <label key={p.id} className="flex items-center gap-1.5 text-sm">
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={form.spouse_ids.includes(p.id)}
                          onChange={(e) =>
                            set(
                              "spouse_ids",
                              e.target.checked
                                ? [...form.spouse_ids, p.id]
                                : form.spouse_ids.filter((id) => id !== p.id),
                            )
                          }
                        />
                        {p.name}
                      </label>
                    ))}
                </div>
              </fieldset>
            </>
          )}

          {error && <p className="text-sm text-destructive">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !form.name.trim()}>
              {submitting ? "Saving…" : editing ? "Save changes" : "Add person"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
