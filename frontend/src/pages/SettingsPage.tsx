import { useQueryClient } from "@tanstack/react-query"
import { Plus, X } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "sonner"

import { FullPageMessage, Header, useMe } from "@/components/AppLayout"
import { PersonAvatar } from "@/components/PersonAvatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useApi } from "@/lib/api"
import type { SocialLink } from "@/lib/types"

export function SettingsPage() {
  const api = useApi()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const { data: me } = useMe()
  const [name, setName] = useState("")
  const [bio, setBio] = useState("")
  const [links, setLinks] = useState<SocialLink[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (me) {
      setName(me.display_name)
      setBio(me.bio ?? "")
      setLinks(me.social_links)
    }
  }, [me])

  if (!me) return <FullPageMessage>Loading…</FullPageMessage>

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["me"] })
    qc.invalidateQueries({ queryKey: ["profile"] })
    qc.invalidateQueries({ queryKey: ["tree"] })
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api.updateMe({
        display_name: name.trim(),
        bio: bio.trim() || null,
        social_links: links
          .filter((l) => l.url.trim())
          .map((l) => ({
            label: l.label.trim() || "Link",
            url: /^https?:\/\//i.test(l.url.trim()) ? l.url.trim() : `https://${l.url.trim()}`,
          })),
      })
      invalidate()
      toast.success("Profile saved")
      navigate(`/users/${me.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save")
    } finally {
      setBusy(false)
    }
  }

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return
    try {
      await api.uploadMyAvatar(file)
      invalidate()
      toast.success("Avatar updated")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    }
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-xl px-4 py-8">
        <Card>
          <CardHeader>
            <CardTitle>Edit profile</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={save} className="grid gap-5">
              <div className="flex items-center gap-4">
                <PersonAvatar name={me.display_name} url={me.avatar_url} className="size-20" />
                <div className="grid gap-2">
                  <Label htmlFor="avatar">Avatar</Label>
                  <Input
                    id="avatar"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={(e) => uploadAvatar(e.target.files?.[0])}
                  />
                  <p className="text-xs text-muted-foreground">
                    Shown on family tree nodes linked to you that don't have their own photo.
                  </p>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="display-name">Display name</Label>
                <Input id="display-name" required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="bio">Bio</Label>
                <Textarea id="bio" maxLength={500} value={bio} onChange={(e) => setBio(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <div className="flex items-center justify-between">
                  <Label>Social links</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setLinks([...links, { label: "", url: "" }])}
                    disabled={links.length >= 10}
                  >
                    <Plus /> Add link
                  </Button>
                </div>
                {links.map((l, i) => (
                  <div key={i} className="flex gap-2">
                    <Input
                      className="w-28"
                      placeholder="Instagram"
                      aria-label="Link label"
                      value={l.label}
                      onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
                    />
                    <Input
                      placeholder="https://…"
                      aria-label="Link URL"
                      value={l.url}
                      onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove link"
                      onClick={() => setLinks(links.filter((_, j) => j !== i))}
                    >
                      <X />
                    </Button>
                  </div>
                ))}
              </div>
              <Button type="submit" disabled={busy || !name.trim()}>
                Save profile
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    </>
  )
}
