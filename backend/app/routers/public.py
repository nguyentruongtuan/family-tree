from fastapi import APIRouter, HTTPException

from app.db import get_db
from app.schemas import TreeDetailOut
from app.services import serialize_nodes, serialize_tree

router = APIRouter(prefix="/api/public", tags=["public"])


@router.get("/trees/{slug}", response_model=TreeDetailOut)
async def get_public_tree(slug: str):
    """Read-only view of a shared tree. Emails and invite state are stripped."""
    db = get_db()
    tree = await db.trees.find_one({"public_slug": slug})
    if tree is None:
        raise HTTPException(404, "This family tree is not shared or the link has been disabled")
    nodes = await db.nodes.find({"tree_id": tree["_id"]}).sort("created_at").to_list()
    return TreeDetailOut(tree=await serialize_tree(tree, None), nodes=await serialize_nodes(nodes, public=True))
