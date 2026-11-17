"""Shared domain logic: access checks, serialization and avatar resolution."""

from typing import Any, Literal

from bson import ObjectId
from fastapi import HTTPException

from app.config import get_settings
from app.db import get_db, oid
from app.schemas import LinkedUserBrief, NodeOut, TreeOut, UserOut

Access = Literal["view", "edit"]


def user_avatar(user: dict[str, Any] | None) -> str | None:
    if not user:
        return None
    return user.get("avatar_url") or user.get("provider_photo_url")


def serialize_user(user: dict[str, Any], *, include_email: bool = False) -> UserOut:
    return UserOut(
        id=str(user["_id"]),
        display_name=user.get("display_name") or "Unnamed",
        email=user.get("email") if include_email else None,
        avatar_url=user_avatar(user),
        bio=user.get("bio"),
        social_links=user.get("social_links") or [],
        created_at=user["created_at"],
    )


def tree_role(tree: dict[str, Any], user: dict[str, Any] | None, is_member: bool) -> str | None:
    if user is None:
        return None
    if tree["owner_id"] == user["_id"]:
        return "owner"
    return "member" if is_member else None


async def serialize_tree(tree: dict[str, Any], role: str | None) -> TreeOut:
    count = await get_db().nodes.count_documents({"tree_id": tree["_id"]})
    return TreeOut(
        id=str(tree["_id"]),
        name=tree["name"],
        description=tree.get("description"),
        owner_id=str(tree["owner_id"]),
        is_public=bool(tree.get("public_slug")),
        public_slug=tree.get("public_slug"),
        role=role,
        node_count=count,
        created_at=tree["created_at"],
    )


async def serialize_nodes(nodes: list[dict[str, Any]], *, public: bool = False) -> list[NodeOut]:
    db = get_db()
    linked_ids = {n["linked_user_id"] for n in nodes if n.get("linked_user_id")}
    users = {u["_id"]: u async for u in db.users.find({"_id": {"$in": list(linked_ids)}})} if linked_ids else {}

    pending: dict[ObjectId, str] = {}
    if not public and nodes:
        async for inv in db.invitations.find(
            {"node_id": {"$in": [n["_id"] for n in nodes]}, "status": "pending"}
        ):
            pending[inv["node_id"]] = inv["email"]

    out = []
    for n in nodes:
        linked = users.get(n.get("linked_user_id"))
        out.append(
            NodeOut(
                id=str(n["_id"]),
                tree_id=str(n["tree_id"]),
                name=n["name"],
                age=n.get("age"),
                email=None if public else n.get("email"),
                gender=n.get("gender"),
                social_links=n.get("social_links") or [],
                parent_ids=[str(p) for p in n.get("parent_ids", [])],
                spouse_ids=[str(s) for s in n.get("spouse_ids", [])],
                photo_url=n.get("photo_url"),
                avatar_url=n.get("photo_url") or user_avatar(linked),
                linked_user=LinkedUserBrief(id=str(linked["_id"]), display_name=linked["display_name"])
                if linked
                else None,
                pending_invite_email=pending.get(n["_id"]),
            )
        )
    return out


async def is_tree_member(tree_id: ObjectId, user_id: ObjectId) -> bool:
    return await get_db().nodes.count_documents({"tree_id": tree_id, "linked_user_id": user_id}, limit=1) > 0


async def get_tree_for(tree_id: str, user: dict[str, Any], access: Access) -> tuple[dict[str, Any], str]:
    """Load a tree the user may access. Owners can edit; users linked to a node can view.

    Anything the user can't see is a 404 so tree ids don't leak.
    """
    tree = await get_db().trees.find_one({"_id": oid(tree_id)})
    if tree is None:
        raise HTTPException(404, "Tree not found")
    if tree["owner_id"] == user["_id"]:
        return tree, "owner"
    if await is_tree_member(tree["_id"], user["_id"]):
        if access == "edit":
            raise HTTPException(403, "Only the tree owner can edit this tree")
        return tree, "member"
    raise HTTPException(404, "Tree not found")


def invite_url(token: str) -> str:
    return f"{get_settings().frontend_url.rstrip('/')}/invite/{token}"


def public_url(slug: str) -> str:
    return f"{get_settings().frontend_url.rstrip('/')}/p/{slug}"
