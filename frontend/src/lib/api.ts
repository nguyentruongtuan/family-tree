import { useAuth } from "@/lib/auth"
import type { Invitation, NodeInput, PersonNode, Tree, TreeDetail, User, UserProfile } from "@/lib/types"

const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Uploaded files come back as "/uploads/..." paths; make them absolute when the API is on another host. */
export function assetUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined
  return url.startsWith("/") ? `${API_URL}${url}` : url
}

type TokenGetter = () => Promise<string | null>

async function request<T>(getToken: TokenGetter | null, path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = getToken ? await getToken() : null
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json")

  const res = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!res.ok) {
    let message = res.statusText
    try {
      const data = await res.json()
      if (typeof data.detail === "string") message = data.detail
      else if (Array.isArray(data.detail)) message = data.detail.map((d: { msg: string }) => d.msg).join(", ")
    } catch {
      /* non-JSON error */
    }
    throw new ApiError(res.status, message)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

function json(method: string, body?: unknown): RequestInit {
  return { method, body: body === undefined ? undefined : JSON.stringify(body) }
}

function upload(file: File): RequestInit {
  const form = new FormData()
  form.append("file", file)
  return { method: "POST", body: form }
}

export function createApi(getToken: TokenGetter | null) {
  const r = <T,>(path: string, init?: RequestInit) => request<T>(getToken, path, init)
  return {
    me: () => r<User>("/api/me"),
    updateMe: (body: Partial<Pick<User, "display_name" | "bio" | "social_links">>) =>
      r<User>("/api/me", json("PATCH", body)),
    uploadMyAvatar: (file: File) => r<User>("/api/me/avatar", upload(file)),
    deleteMyAvatar: () => r<User>("/api/me/avatar", { method: "DELETE" }),
    profile: (userId: string) => r<UserProfile>(`/api/users/${userId}`),

    trees: () => r<Tree[]>("/api/trees"),
    createTree: (body: { name: string; description?: string | null }) => r<Tree>("/api/trees", json("POST", body)),
    tree: (id: string) => r<TreeDetail>(`/api/trees/${id}`),
    updateTree: (id: string, body: { name?: string; description?: string | null }) =>
      r<Tree>(`/api/trees/${id}`, json("PATCH", body)),
    deleteTree: (id: string) => r<void>(`/api/trees/${id}`, { method: "DELETE" }),
    share: (id: string) => r<Tree>(`/api/trees/${id}/share`, { method: "POST" }),
    unshare: (id: string) => r<Tree>(`/api/trees/${id}/share`, { method: "DELETE" }),

    createNode: (treeId: string, body: NodeInput) => r<PersonNode>(`/api/trees/${treeId}/nodes`, json("POST", body)),
    updateNode: (treeId: string, nodeId: string, body: Partial<NodeInput>) =>
      r<PersonNode>(`/api/trees/${treeId}/nodes/${nodeId}`, json("PATCH", body)),
    deleteNode: (treeId: string, nodeId: string) =>
      r<void>(`/api/trees/${treeId}/nodes/${nodeId}`, { method: "DELETE" }),
    uploadNodePhoto: (treeId: string, nodeId: string, file: File) =>
      r<PersonNode>(`/api/trees/${treeId}/nodes/${nodeId}/photo`, upload(file)),
    deleteNodePhoto: (treeId: string, nodeId: string) =>
      r<PersonNode>(`/api/trees/${treeId}/nodes/${nodeId}/photo`, { method: "DELETE" }),
    unlinkNode: (treeId: string, nodeId: string) =>
      r<PersonNode>(`/api/trees/${treeId}/nodes/${nodeId}/link`, { method: "DELETE" }),

    invite: (treeId: string, nodeId: string, email: string) =>
      r<Invitation>(`/api/trees/${treeId}/nodes/${nodeId}/invite`, json("POST", { email })),
    revokeInvite: (treeId: string, nodeId: string) =>
      r<void>(`/api/trees/${treeId}/nodes/${nodeId}/invite`, { method: "DELETE" }),
    invitations: () => r<Invitation[]>("/api/invitations"),
    invitation: (token: string) => r<Invitation>(`/api/invitations/${token}`),
    acceptInvitation: (token: string) => r<PersonNode>(`/api/invitations/${token}/accept`, { method: "POST" }),
    declineInvitation: (token: string) => r<void>(`/api/invitations/${token}/decline`, { method: "POST" }),

    publicTree: (slug: string) => r<TreeDetail>(`/api/public/trees/${slug}`),
  }
}

export type Api = ReturnType<typeof createApi>

export function useApi(): Api {
  const { getToken, user } = useAuth()
  return createApi(user ? getToken : null)
}
