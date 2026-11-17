import { ExternalLink } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"

import { CopyField } from "@/components/CopyField"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useApi } from "@/lib/api"
import type { Tree } from "@/lib/types"

export function ShareDialog({
  tree,
  open,
  onOpenChange,
  onChanged,
}: {
  tree: Tree
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const api = useApi()
  const [busy, setBusy] = useState(false)
  const url = tree.public_slug ? `${window.location.origin}/p/${tree.public_slug}` : null

  const toggle = async () => {
    setBusy(true)
    try {
      await (tree.is_public ? api.unshare(tree.id) : api.share(tree.id))
      onChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update sharing")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Share as a public website</DialogTitle>
          <DialogDescription>
            Anyone with the link can view names, ages, photos and social links — no sign-in needed. Email addresses are
            never shown publicly.
          </DialogDescription>
        </DialogHeader>
        {url ? (
          <div className="grid gap-2">
            <CopyField value={url} label="Public link" />
            <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm underline">
              Open public page <ExternalLink className="size-3.5" />
            </a>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">This tree is private. Only you and invited members can see it.</p>
        )}
        <DialogFooter>
          <Button variant={tree.is_public ? "destructive" : "default"} onClick={toggle} disabled={busy}>
            {tree.is_public ? "Disable public link" : "Create public link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
