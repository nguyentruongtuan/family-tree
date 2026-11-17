import { UserRound } from "lucide-react"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { assetUrl } from "@/lib/api"
import { cn } from "@/lib/utils"

/**
 * Shows the resolved avatar URL (the API already picks node photo -> linked user avatar),
 * or a generic person placeholder when there is none or the image fails to load.
 */
export function PersonAvatar({
  name,
  url,
  className,
}: {
  name: string
  url: string | null | undefined
  className?: string
}) {
  return (
    <Avatar className={cn("size-10", className)}>
      {url ? <AvatarImage src={assetUrl(url)} alt={name} className="object-cover" /> : null}
      <AvatarFallback className="bg-muted text-muted-foreground" aria-label={name}>
        <UserRound className="size-3/5" />
      </AvatarFallback>
    </Avatar>
  )
}
