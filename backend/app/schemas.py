from datetime import datetime
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, HttpUrl, field_validator

Gender = Literal["male", "female", "other"]
TreeRole = Literal["owner", "member"]


class SocialLink(BaseModel):
    label: str = Field(min_length=1, max_length=40)
    url: HttpUrl

    def to_doc(self) -> dict:
        return {"label": self.label, "url": str(self.url)}


# ---------- users ----------


class UserOut(BaseModel):
    id: str
    display_name: str
    email: str | None = None  # only included for the user themselves
    avatar_url: str | None
    bio: str | None
    social_links: list[SocialLink]
    created_at: datetime


class UserUpdate(BaseModel):
    display_name: str | None = Field(default=None, min_length=1, max_length=80)
    bio: str | None = Field(default=None, max_length=500)
    social_links: list[SocialLink] | None = Field(default=None, max_length=10)


class UserTreeSummary(BaseModel):
    id: str
    name: str
    is_public: bool
    public_slug: str | None


class UserProfileOut(UserOut):
    trees: list[UserTreeSummary]


# ---------- trees ----------


class TreeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class TreeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=1000)


class TreeOut(BaseModel):
    id: str
    name: str
    description: str | None
    owner_id: str
    is_public: bool
    public_slug: str | None
    role: TreeRole | None  # None when viewed through the public link
    node_count: int
    created_at: datetime


# ---------- nodes ----------


class NodeBase(BaseModel):
    @field_validator("parent_ids", "spouse_ids", check_fields=False)
    @classmethod
    def _dedupe(cls, v: list[str] | None) -> list[str] | None:
        return list(dict.fromkeys(v)) if v is not None else v


class NodeCreate(NodeBase):
    name: str = Field(min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=150)
    email: EmailStr | None = None
    gender: Gender | None = None
    social_links: list[SocialLink] = Field(default_factory=list, max_length=10)
    parent_ids: list[str] = Field(default_factory=list, max_length=2)
    spouse_ids: list[str] = Field(default_factory=list, max_length=10)


class NodeUpdate(NodeBase):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    age: int | None = Field(default=None, ge=0, le=150)
    email: EmailStr | None = None
    gender: Gender | None = None
    social_links: list[SocialLink] | None = Field(default=None, max_length=10)
    parent_ids: list[str] | None = Field(default=None, max_length=2)
    spouse_ids: list[str] | None = Field(default=None, max_length=10)


class LinkedUserBrief(BaseModel):
    id: str
    display_name: str


class NodeOut(BaseModel):
    id: str
    tree_id: str
    name: str
    age: int | None
    email: str | None
    gender: Gender | None
    social_links: list[SocialLink]
    parent_ids: list[str]
    spouse_ids: list[str]
    photo_url: str | None  # photo uploaded for this node
    avatar_url: str | None  # resolved: node photo -> linked user avatar -> None (placeholder)
    linked_user: LinkedUserBrief | None
    pending_invite_email: str | None


class TreeDetailOut(BaseModel):
    tree: TreeOut
    nodes: list[NodeOut]


# ---------- invitations ----------


class InvitationCreate(BaseModel):
    email: EmailStr | None = None  # defaults to the node's email


class InvitationOut(BaseModel):
    id: str
    token: str
    email: str
    status: Literal["pending", "accepted", "declined", "revoked"]
    tree_id: str
    tree_name: str
    node_id: str
    node_name: str
    invited_by_name: str
    invite_url: str
    created_at: datetime
    expires_at: datetime
