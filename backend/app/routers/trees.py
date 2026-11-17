import secrets
from datetime import UTC, datetime

from fastapi import APIRouter, status

from app.auth import CurrentUser
from app.db import get_db
from app.schemas import TreeCreate, TreeDetailOut, TreeOut, TreeUpdate
from app.services import get_tree_for, serialize_nodes, serialize_tree
from app.uploads import delete_image

router = APIRouter(prefix="/api/trees", tags=["trees"])


@router.get("", response_model=list[TreeOut])
async def list_trees(user: CurrentUser):
    """Trees the user owns plus trees where they are linked to a node."""
    db = get_db()
    member_ids = await db.nodes.distinct("tree_id", {"linked_user_id": user["_id"]})
    out = []
    async for t in db.trees.find({"$or": [{"owner_id": user["_id"]}, {"_id": {"$in": member_ids}}]}).sort(
        "created_at", -1
    ):
        out.append(await serialize_tree(t, "owner" if t["owner_id"] == user["_id"] else "member"))
    return out


@router.post("", response_model=TreeOut, status_code=status.HTTP_201_CREATED)
async def create_tree(body: TreeCreate, user: CurrentUser):
    now = datetime.now(UTC)
    doc = {
        "name": body.name,
        "description": body.description,
        "owner_id": user["_id"],
        "created_at": now,
        "updated_at": now,
    }
    result = await get_db().trees.insert_one(doc)
    doc["_id"] = result.inserted_id
    return await serialize_tree(doc, "owner")


@router.get("/{tree_id}", response_model=TreeDetailOut)
async def get_tree(tree_id: str, user: CurrentUser):
    tree, role = await get_tree_for(tree_id, user, "view")
    nodes = await get_db().nodes.find({"tree_id": tree["_id"]}).sort("created_at").to_list()
    return TreeDetailOut(tree=await serialize_tree(tree, role), nodes=await serialize_nodes(nodes))


@router.patch("/{tree_id}", response_model=TreeOut)
async def update_tree(tree_id: str, body: TreeUpdate, user: CurrentUser):
    tree, role = await get_tree_for(tree_id, user, "edit")
    changes = body.model_dump(exclude_unset=True)
    if changes.get("name") is None:
        changes.pop("name", None)
    if changes:
        changes["updated_at"] = datetime.now(UTC)
        await get_db().trees.update_one({"_id": tree["_id"]}, {"$set": changes})
        tree = {**tree, **changes}
    return await serialize_tree(tree, role)


@router.delete("/{tree_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tree(tree_id: str, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    db = get_db()
    async for n in db.nodes.find({"tree_id": tree["_id"], "photo_url": {"$ne": None}}, {"photo_url": 1}):
        delete_image(n["photo_url"])
    await db.nodes.delete_many({"tree_id": tree["_id"]})
    await db.invitations.delete_many({"tree_id": tree["_id"]})
    await db.trees.delete_one({"_id": tree["_id"]})


@router.post("/{tree_id}/share", response_model=TreeOut)
async def enable_public_link(tree_id: str, user: CurrentUser):
    """Publish the tree at /p/<slug>. Idempotent: an existing slug is kept."""
    tree, role = await get_tree_for(tree_id, user, "edit")
    if not tree.get("public_slug"):
        slug = secrets.token_urlsafe(9)
        await get_db().trees.update_one({"_id": tree["_id"]}, {"$set": {"public_slug": slug}})
        tree = {**tree, "public_slug": slug}
    return await serialize_tree(tree, role)


@router.delete("/{tree_id}/share", response_model=TreeOut)
async def disable_public_link(tree_id: str, user: CurrentUser):
    tree, role = await get_tree_for(tree_id, user, "edit")
    if tree.get("public_slug"):
        await get_db().trees.update_one({"_id": tree["_id"]}, {"$unset": {"public_slug": ""}})
        tree = {k: v for k, v in tree.items() if k != "public_slug"}
    return await serialize_tree(tree, role)
