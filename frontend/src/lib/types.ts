export type Gender = "male" | "female" | "other"

export interface SocialLink {
  label: string
  url: string
}

export interface User {
  id: string
  display_name: string
  email: string | null
  avatar_url: string | null
  bio: string | null
  social_links: SocialLink[]
  created_at: string
}

export interface UserTreeSummary {
  id: string
  name: string
  is_public: boolean
  public_slug: string | null
}

export interface UserProfile extends User {
  trees: UserTreeSummary[]
}

export interface Tree {
  id: string
  name: string
  description: string | null
  owner_id: string
  is_public: boolean
  public_slug: string | null
  role: "owner" | "member" | null
  node_count: number
  created_at: string
}

export interface PersonNode {
  id: string
  tree_id: string
  name: string
  age: number | null
  email: string | null
  gender: Gender | null
  social_links: SocialLink[]
  parent_ids: string[]
  spouse_ids: string[]
  photo_url: string | null
  avatar_url: string | null
  linked_user: { id: string; display_name: string } | null
  pending_invite_email: string | null
}

export interface TreeDetail {
  tree: Tree
  nodes: PersonNode[]
}

export interface Invitation {
  id: string
  token: string
  email: string
  status: "pending" | "accepted" | "declined" | "revoked"
  tree_id: string
  tree_name: string
  node_id: string
  node_name: string
  invited_by_name: string
  invite_url: string
  created_at: string
  expires_at: string
}

export interface NodeInput {
  name: string
  age: number | null
  email: string | null
  gender: Gender | null
  social_links: SocialLink[]
  parent_ids: string[]
  spouse_ids: string[]
}
