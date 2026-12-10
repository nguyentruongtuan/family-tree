import { useQuery } from "@tanstack/react-query"
import { LogOut, Network, Settings, UserRound } from "lucide-react"
import type { ReactNode } from "react"
import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom"

import { PersonAvatar } from "@/components/PersonAvatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useApi } from "@/lib/api"
import { useAuth } from "@/lib/auth"

export function Brand() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold">
      <span className="grid size-7 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Network className="size-4" />
      </span>
      Family Tree
    </Link>
  )
}

export function useMe() {
  const api = useApi()
  const { user } = useAuth()
  return useQuery({ queryKey: ["me", user?.uid], queryFn: api.me, enabled: Boolean(user) })
}

function useLogout() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  return async () => {
    await signOut()
    navigate("/login")
  }
}

function LogoutButton() {
  const logout = useLogout()
  return (
    <Button variant="ghost" size="sm" className="h-9 gap-1.5" onClick={logout} aria-label="Log out" title="Log out">
      <LogOut className="size-4" />
      <span className="hidden sm:inline">Log out</span>
    </Button>
  )
}

function UserMenu() {
  const logout = useLogout()
  const { data: me } = useMe()
  const navigate = useNavigate()
  if (!me) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" className="h-9 gap-2 px-1.5" aria-label="Account menu">
            <PersonAvatar name={me.display_name} url={me.avatar_url} className="size-7" />
            <span className="hidden max-w-32 truncate sm:inline">{me.display_name}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel className="truncate">{me.email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate(`/users/${me.id}`)}>
          <UserRound /> My profile
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/settings")}>
          <Settings /> Edit profile
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={logout}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Header({ children }: { children?: ReactNode }) {
  const { user } = useAuth()
  return (
    <header className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <Brand />
        <div className="flex-1">{children}</div>
        {user ? (
          <>
            <UserMenu />
            <LogoutButton />
          </>
        ) : (
          <Button size="sm" nativeButton={false} render={<Link to="/login" />}>
            Sign in
          </Button>
        )}
      </div>
    </header>
  )
}

/** Layout for signed-in pages; bounces to /login and comes back afterwards. */
export function RequireAuth() {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageMessage>Loading…</FullPageMessage>
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <Outlet />
}

export function FullPageMessage({ children }: { children: ReactNode }) {
  return <div className="grid min-h-[60vh] place-items-center p-6 text-center text-muted-foreground">{children}</div>
}
