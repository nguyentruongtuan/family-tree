import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import APIRouter, HTTPException, status

from app.auth import CurrentUser
from app.db import get_db, oid
from app.schemas import InvitationCreate, InvitationOut, NodeOut
from app.services import get_tree_for, invite_url, serialize_nodes

router = APIRouter(prefix="/api", tags=["invitations"])

INVITE_TTL = timedelta(days=14)


async def _serialize(inv: dict[str, Any]) -> InvitationOut:
    db = get_db()
    tree = await db.trees.find_one({"_id": inv["tree_id"]}, {"name": 1})
    node = await db.nodes.find_one({"_id": inv["node_id"]}, {"name": 1})
    inviter = await db.users.find_one({"_id": inv["invited_by"]}, {"display_name": 1})
    return InvitationOut(
        id=str(inv["_id"]),
        token=inv["token"],
        email=inv["email"],
        status=inv["status"],
        tree_id=str(inv["tree_id"]),
        tree_name=tree["name"] if tree else "Deleted tree",
        node_id=str(inv["node_id"]),
        node_name=node["name"] if node else "Deleted person",
        invited_by_name=inviter["display_name"] if inviter else "Someone",
        invite_url=invite_url(inv["token"]),
        created_at=inv["created_at"],
        expires_at=inv["expires_at"],
    )


@router.post(
    "/trees/{tree_id}/nodes/{node_id}/invite",
    response_model=InvitationOut,
    status_code=status.HTTP_201_CREATED,
)
async def invite_to_node(tree_id: str, node_id: str, body: InvitationCreate, user: CurrentUser):
    """Invite someone to claim this person. Replaces any pending invite for the same person.

    No email is sent by the server; the response carries the invite link to share, and the
    invitee also sees it on their dashboard once they sign in with the invited email.
    """
    tree, _ = await get_tree_for(tree_id, user, "edit")
    db = get_db()
    node = await db.nodes.find_one({"_id": oid(node_id), "tree_id": tree["_id"]})
    if node is None:
        raise HTTPException(404, "Person not found")
    if node.get("linked_user_id"):
        raise HTTPException(409, "This person is already linked to a user")
    email = (body.email or node.get("email") or "").lower()
    if not email:
        raise HTTPException(422, "Provide an email to send the invitation to")

    now = datetime.now(UTC)
    await db.invitations.update_many(
        {"node_id": node["_id"], "status": "pending"}, {"$set": {"status": "revoked", "updated_at": now}}
    )
    inv = {
        "token": secrets.token_urlsafe(24),
        "email": email,
        "status": "pending",
        "tree_id": tree["_id"],
        "node_id": node["_id"],
        "invited_by": user["_id"],
        "created_at": now,
        "expires_at": now + INVITE_TTL,
    }
    inv["_id"] = (await db.invitations.insert_one(inv)).inserted_id
    if not node.get("email"):
        await db.nodes.update_one({"_id": node["_id"]}, {"$set": {"email": email}})
    return await _serialize(inv)


@router.delete("/trees/{tree_id}/nodes/{node_id}/invite", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(tree_id: str, node_id: str, user: CurrentUser):
    tree, _ = await get_tree_for(tree_id, user, "edit")
    await get_db().invitations.update_many(
        {"tree_id": tree["_id"], "node_id": oid(node_id), "status": "pending"},
        {"$set": {"status": "revoked", "updated_at": datetime.now(UTC)}},
    )


@router.get("/invitations", response_model=list[InvitationOut])
async def my_invitations(user: CurrentUser):
    """Pending invitations addressed to the signed-in user's email."""
    if not user.get("email"):
        return []
    cursor = get_db().invitations.find(
        {"email": user["email"], "status": "pending", "expires_at": {"$gt": datetime.now(UTC)}}
    ).sort("created_at", -1)
    return [await _serialize(inv) async for inv in cursor]


async def _load_pending(token: str, user: dict[str, Any]) -> dict[str, Any]:
    inv = await get_db().invitations.find_one({"token": token})
    if inv is None:
        raise HTTPException(404, "Invitation not found")
    if inv["status"] != "pending":
        raise HTTPException(410, f"This invitation has been {inv['status']}")
    if inv["expires_at"] <= datetime.now(UTC):
        raise HTTPException(410, "This invitation has expired")
    if (user.get("email") or "").lower() != inv["email"]:
        raise HTTPException(403, f"This invitation was sent to {inv['email']}. Sign in with that email to accept it.")
    return inv


@router.get("/invitations/{token}", response_model=InvitationOut)
async def get_invitation(token: str, user: CurrentUser):
    inv = await get_db().invitations.find_one({"token": token})
    if inv is None:
        raise HTTPException(404, "Invitation not found")
    return await _serialize(inv)


@router.post("/invitations/{token}/accept", response_model=NodeOut)
async def accept_invitation(token: str, user: CurrentUser):
    inv = await _load_pending(token, user)
    db = get_db()
    if await db.nodes.count_documents({"tree_id": inv["tree_id"], "linked_user_id": user["_id"]}, limit=1):
        raise HTTPException(409, "You are already linked to someone in this tree")
    result = await db.nodes.update_one(
        {"_id": inv["node_id"], "linked_user_id": None}, {"$set": {"linked_user_id": user["_id"]}}
    )
    if result.matched_count == 0:
        raise HTTPException(409, "This person is no longer available to claim")
    now = datetime.now(UTC)
    await db.invitations.update_one(
        {"_id": inv["_id"]}, {"$set": {"status": "accepted", "accepted_by": user["_id"], "updated_at": now}}
    )
    node = await db.nodes.find_one({"_id": inv["node_id"]})
    return (await serialize_nodes([node]))[0]


@router.post("/invitations/{token}/decline", status_code=status.HTTP_204_NO_CONTENT)
async def decline_invitation(token: str, user: CurrentUser):
    inv = await _load_pending(token, user)
    await get_db().invitations.update_one(
        {"_id": inv["_id"]}, {"$set": {"status": "declined", "updated_at": datetime.now(UTC)}}
    )
