import { useQuery } from "@tanstack/react-query"
import { ExternalLink, Globe, Lock, Mail } from "lucide-react"
import { Link, useParams } from "react-router-dom"

import { FullPageMessage, Header, useMe } from "@/components/AppLayout"
import { PersonAvatar } from "@/components/PersonAvatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useApi } from "@/lib/api"

export function ProfilePage() {
  const { userId = "" } = useParams()
  const api = useApi()
  const { data: me } = useMe()
  const { data: profile, isLoading, error } = useQuery({
    queryKey: ["profile", userId, me?.id],
    queryFn: () => api.profile(userId),
  })

  return (
    <>
      <Header />
      {isLoading ? (
        <FullPageMessage>Loading profile…</FullPageMessage>
      ) : error || !profile ? (
        <FullPageMessage>{error?.message ?? "Profile not found"}</FullPageMessage>
      ) : (
        <main className="mx-auto grid max-w-2xl gap-6 px-4 py-10">
          <div className="flex flex-col items-center gap-3 text-center">
            <PersonAvatar name={profile.display_name} url={profile.avatar_url} className="size-28" />
            <h1 className="text-2xl font-semibold">{profile.display_name}</h1>
            {profile.email && (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Mail className="size-4" /> {profile.email}
              </p>
            )}
            {profile.bio && <p className="max-w-prose whitespace-pre-line text-muted-foreground">{profile.bio}</p>}
            {profile.social_links.length > 0 && (
              <div className="flex flex-wrap justify-center gap-2">
                {profile.social_links.map((l) => (
                  <Button
                    key={l.url}
                    variant="outline"
                    size="sm"
                    nativeButton={false} render={<a href={l.url} target="_blank" rel="noreferrer noopener" />}
                  >
                    {l.label} <ExternalLink />
                  </Button>
                ))}
              </div>
            )}
            {me?.id === profile.id && (
              <Button variant="secondary" size="sm" nativeButton={false} render={<Link to="/settings" />}>
                Edit profile
              </Button>
            )}
          </div>

          <section className="grid gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">Family trees</h2>
            {profile.trees.length === 0 && (
              <p className="text-sm text-muted-foreground">No family trees you can see.</p>
            )}
            {profile.trees.map((t) => (
              <Card key={t.id} size="sm">
                <CardContent className="flex items-center gap-3">
                  <span className="flex-1 font-medium">{t.name}</span>
                  <Badge variant="outline">
                    {t.is_public ? <Globe /> : <Lock />} {t.is_public ? "Public" : "Private"}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    // Private trees listed here are ones the viewer can already open.
                    nativeButton={false} render={<Link to={t.public_slug ? `/p/${t.public_slug}` : `/trees/${t.id}`} />}
                  >
                    View
                  </Button>
                </CardContent>
              </Card>
            ))}
          </section>
        </main>
      )}
    </>
  )
}
