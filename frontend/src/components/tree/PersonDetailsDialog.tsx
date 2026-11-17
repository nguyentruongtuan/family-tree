import { ExternalLink, Mail } from "lucide-react"

import { PersonAvatar } from "@/components/PersonAvatar"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { PersonNode } from "@/lib/types"

/** Read-only details for a person who isn't linked to a user profile. */
export function PersonDetailsDialog({
  person,
  people,
  onOpenChange,
}: {
  person: PersonNode | null
  people: PersonNode[]
  onOpenChange: (open: boolean) => void
}) {
  if (!person) return null
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name
  const parents = person.parent_ids.map(nameOf).filter(Boolean)
  const spouses = person.spouse_ids.map(nameOf).filter(Boolean)
  const children = people.filter((p) => p.parent_ids.includes(person.id)).map((p) => p.name)

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader className="items-center text-center">
          <PersonAvatar name={person.name} url={person.avatar_url} className="size-20" />
          <DialogTitle className="text-lg">{person.name}</DialogTitle>
          {person.age != null && <p className="text-sm text-muted-foreground">{person.age} years old</p>}
        </DialogHeader>
        <dl className="grid gap-2 text-sm">
          {person.email && (
            <div className="flex items-center gap-2">
              <Mail className="size-4 text-muted-foreground" />
              <a href={`mailto:${person.email}`} className="underline">
                {person.email}
              </a>
            </div>
          )}
          {[
            ["Parents", parents],
            ["Spouse", spouses],
            ["Children", children],
          ].map(([label, names]) =>
            (names as string[]).length ? (
              <div key={label as string} className="flex gap-2">
                <dt className="w-16 shrink-0 text-muted-foreground">{label}</dt>
                <dd>{(names as string[]).join(", ")}</dd>
              </div>
            ) : null,
          )}
        </dl>
        {person.social_links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {person.social_links.map((l) => (
              <a
                key={l.url}
                href={l.url}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-muted"
              >
                {l.label} <ExternalLink className="size-3" />
              </a>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
