from datetime import UTC, datetime
from typing import Any

from bson import ObjectId
from fastapi import APIRouter, HTTPException, UploadFile, status

from app.auth import CurrentUser
from app.db import get_db, oid
from app.schemas import NodeCreate, NodeOut, NodeUpdate
from app.services import get_tree_for, serialize_nodes
from app.uploads import delete_image, save_image

router = APIRouter(prefix="/api/trees/{tree_id}/nodes", tags=["nodes"])


async def _load_node(tree_id: ObjectId, node_id: str) -> dict[str, Any]:
    node = await get_db().nodes.find_one({"_id": oid(node_id), "tree_id": tree_id})
    if node is None:
        raise HTTPException(404, "Person not found")
    return node


def _descendants(start: ObjectId, parents_of: dict[ObjectId, list[ObjectId]]) -> set[ObjectId]:
    children: dict[ObjectId, list[ObjectId]] = {}
    for child, parents in parents_of.items():
        for p in parents:
            children.setdefault(p, []).append(child)
    seen: set[ObjectId] = set()
    stack = [start]
    while stack:
        for c in children.get(stack.pop(), []):
            if c not in seen:
                seen.add(c)
                stack.append(c)
    return seen


async def _validate_relations(
    tree_id: ObjectId, node_id: ObjectId | None, parent_ids: list[str], spouse_ids: list[str]
) -> tuple[list[ObjectId], list[ObjectId]]:
    """Check that relatives exist in this tree and that parent links stay acyclic."""
    parents = [oid(p) for p in parent_ids]
    spouses = [oid(s) for s in spouse_ids]
    if node_id is not None and (node_id in parents or node_id in spouses):
        raise HTTPException(422, "A person cannot be their own parent or spouse")
    if set(parents) & set(spouses):
        raise HTTPException(422, "A person cannot be both a parent and a spouse")

    parents_of = {
        n["_id"]: n.get("parent_ids", [])
        async for n in get_db().nodes.find({"tree_id": tree_id}, {"parent_ids": 1})
    }
    unknown = [str(i) for i in parents + spouses if i not in parents_of]
    if unknown:
        raise HTTPException(422, f"Unknown people in this tree: {', '.join(unknown)}")
    if node_id is not None:
        descendants = _descendants(node_id, parents_of)
        if any(p in descendants for p in parents):
            raise HTTPException(422, "A descendant cannot also be a parent")
        if any(s in descendants for s in spouses):
            raise HTTPException(422, "A descendant cannot also be a spouse")
    return parents, spouses


async def _sync_spouses(node_id: ObjectId, old: list[ObjectId], new: list[ObjectId]) -> None:
    """Spouse links are symmetric; mirror additions and removals on the other person."""
    db = get_db()
    added = [s for s in new if s not in old]
    removed = [s for s in old if s not in new]
    if added:
        await db.nodes.update_many({"_id": {"$in": added}}, {"$addToSet": {"spouse_ids": node_id}})
    if removed:
        await db.nodes.update_many({"_id": {"$in": removed}}, {"$pull": {"spouse_ids": node_id}})


async def _out(node_id: ObjectId) -> NodeOut:
    node = await get_db().nodes.find_one({"_id": node_id})
    return (await serialize_nodes([node]))[0]


@router.post("", response_model=NodeOut, status_code=status.HTTP_201_CREATED)
async def create_node(tree_id: str, body: NodeCreate, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    parents, spouses = await _validate_relations(tree["_id"], None, body.parent_ids, body.spouse_ids)
    now = datetime.now(UTC)
    doc = {
        "tree_id": tree["_id"],
        "name": body.name,
        "age": body.age,
        "email": body.email.lower() if body.email else None,
        "gender": body.gender,
        "social_links": [link.to_doc() for link in body.social_links],
        "parent_ids": parents,
        "spouse_ids": spouses,
        "photo_url": None,
        "linked_user_id": None,
        "created_at": now,
        "updated_at": now,
    }
    result = await get_db().nodes.insert_one(doc)
    await _sync_spouses(result.inserted_id, [], spouses)
    return await _out(result.inserted_id)


@router.patch("/{node_id}", response_model=NodeOut)
async def update_node(tree_id: str, node_id: str, body: NodeUpdate, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    node = await _load_node(tree["_id"], node_id)
    changes = body.model_dump(exclude_unset=True)
    if changes.get("name") is None:
        changes.pop("name", None)

    if "parent_ids" in changes or "spouse_ids" in changes:
        parent_ids = body.parent_ids if body.parent_ids is not None else [str(p) for p in node["parent_ids"]]
        spouse_ids = body.spouse_ids if body.spouse_ids is not None else [str(s) for s in node["spouse_ids"]]
        parents, spouses = await _validate_relations(tree["_id"], node["_id"], parent_ids, spouse_ids)
        changes["parent_ids"], changes["spouse_ids"] = parents, spouses
    if "social_links" in changes:
        changes["social_links"] = [link.to_doc() for link in body.social_links or []]
    if changes.get("email"):
        changes["email"] = changes["email"].lower()

    if changes:
        changes["updated_at"] = datetime.now(UTC)
        await get_db().nodes.update_one({"_id": node["_id"]}, {"$set": changes})
        if "spouse_ids" in changes:
            await _sync_spouses(node["_id"], node.get("spouse_ids", []), changes["spouse_ids"])
    return await _out(node["_id"])


@router.delete("/{node_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_node(tree_id: str, node_id: str, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    node = await _load_node(tree["_id"], node_id)
    db = get_db()
    await db.nodes.update_many(
        {"tree_id": tree["_id"]}, {"$pull": {"parent_ids": node["_id"], "spouse_ids": node["_id"]}}
    )
    await db.invitations.delete_many({"node_id": node["_id"]})
    await db.nodes.delete_one({"_id": node["_id"]})
    delete_image(node.get("photo_url"))


@router.post("/{node_id}/photo", response_model=NodeOut)
async def upload_node_photo(tree_id: str, node_id: str, file: UploadFile, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    node = await _load_node(tree["_id"], node_id)
    url = await save_image(file)
    await get_db().nodes.update_one({"_id": node["_id"]}, {"$set": {"photo_url": url}})
    delete_image(node.get("photo_url"))
    return await _out(node["_id"])


@router.delete("/{node_id}/photo", response_model=NodeOut)
async def delete_node_photo(tree_id: str, node_id: str, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    node = await _load_node(tree["_id"], node_id)
    await get_db().nodes.update_one({"_id": node["_id"]}, {"$set": {"photo_url": None}})
    delete_image(node.get("photo_url"))
    return await _out(node["_id"])


@router.delete("/{node_id}/link", response_model=NodeOut)
async def unlink_user(tree_id: str, node_id: str, user: CurrentUser):
    """Detach the user account linked to this person (the person stays in the tree)."""
    tree, _ = await get_tree_for(tree_id, user, "edit")
    node = await _load_node(tree["_id"], node_id)
    await get_db().nodes.update_one({"_id": node["_id"]}, {"$set": {"linked_user_id": None}})
    return await _out(node["_id"])
