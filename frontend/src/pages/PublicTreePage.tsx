import { useQuery } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"

import { FullPageMessage, Header } from "@/components/AppLayout"
import { FamilyTreeChart } from "@/components/tree/FamilyTreeChart"
import { PersonDetailsDialog } from "@/components/tree/PersonDetailsDialog"
import { createApi } from "@/lib/api"
import type { PersonNode } from "@/lib/types"

const publicApi = createApi(null)

/** The shareable, sign-in-free website for a tree. */
export function PublicTreePage() {
  const { slug = "" } = useParams()
  const [selected, setSelected] = useState<PersonNode | null>(null)
  const { data, isLoading, error } = useQuery({ queryKey: ["public", slug], queryFn: () => publicApi.publicTree(slug) })

  useEffect(() => {
    if (data) document.title = `${data.tree.name} · Family Tree`
  }, [data])

  if (isLoading) return <FullPageMessage>Loading…</FullPageMessage>
  if (error || !data) return <FullPageMessage>{error?.message ?? "Not found"}</FullPageMessage>

  return (
    <div className="flex h-svh flex-col">
      <Header />
      <div className="border-b">
        <div className="mx-auto max-w-6xl px-4 py-5 text-center">
          <h1 className="text-2xl font-semibold">{data.tree.name}</h1>
          {data.tree.description && <p className="mt-1 text-muted-foreground">{data.tree.description}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            {data.nodes.length} {data.nodes.length === 1 ? "person" : "people"}
          </p>
        </div>
      </div>
      <main className="flex-1 bg-muted/30">
        {data.nodes.length ? (
          <FamilyTreeChart people={data.nodes} onSelect={setSelected} />
        ) : (
          <FullPageMessage>This tree has no one in it yet.</FullPageMessage>
        )}
      </main>
      <PersonDetailsDialog person={selected} people={data.nodes} onOpenChange={(o) => !o && setSelected(null)} />
    </div>
  )
}
