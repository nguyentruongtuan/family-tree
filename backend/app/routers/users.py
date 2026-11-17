from fastapi import APIRouter, HTTPException, UploadFile

from app.auth import CurrentUser, OptionalUser
from app.db import get_db, oid
from app.schemas import UserOut, UserProfileOut, UserTreeSummary, UserUpdate
from app.services import serialize_user
from app.uploads import delete_image, save_image

router = APIRouter(prefix="/api", tags=["users"])


@router.get("/me", response_model=UserOut)
async def get_me(user: CurrentUser):
    return serialize_user(user, include_email=True)


@router.patch("/me", response_model=UserOut)
async def update_me(body: UserUpdate, user: CurrentUser):
    changes = body.model_dump(exclude_unset=True)
    if "social_links" in changes:
        changes["social_links"] = [link.to_doc() for link in body.social_links or []]
    if changes.get("display_name") is None:
        changes.pop("display_name", None)
    if changes:
        await get_db().users.update_one({"_id": user["_id"]}, {"$set": changes})
        user = {**user, **changes}
    return serialize_user(user, include_email=True)


@router.post("/me/avatar", response_model=UserOut)
async def upload_my_avatar(file: UploadFile, user: CurrentUser):
    url = await save_image(file)
    await get_db().users.update_one({"_id": user["_id"]}, {"$set": {"avatar_url": url}})
    delete_image(user.get("avatar_url"))
    return serialize_user({**user, "avatar_url": url}, include_email=True)


@router.delete("/me/avatar", response_model=UserOut)
async def delete_my_avatar(user: CurrentUser):
    await get_db().users.update_one({"_id": user["_id"]}, {"$set": {"avatar_url": None}})
    delete_image(user.get("avatar_url"))
    return serialize_user({**user, "avatar_url": None}, include_email=True)


@router.get("/users/{user_id}", response_model=UserProfileOut)
async def get_profile(user_id: str, viewer: OptionalUser):
    """Public profile. Lists the trees this person belongs to that the viewer can also see."""
    db = get_db()
    target = await db.users.find_one({"_id": oid(user_id)})
    if target is None:
        raise HTTPException(404, "User not found")

    tree_ids = set(await db.nodes.distinct("tree_id", {"linked_user_id": target["_id"]}))
    tree_ids |= set(await db.trees.distinct("_id", {"owner_id": target["_id"]}))

    viewer_tree_ids: set = set()
    if viewer is not None:
        viewer_tree_ids = set(await db.nodes.distinct("tree_id", {"linked_user_id": viewer["_id"]}))
        viewer_tree_ids |= set(await db.trees.distinct("_id", {"owner_id": viewer["_id"]}))

    trees = []
    async for t in db.trees.find({"_id": {"$in": list(tree_ids)}}).sort("name"):
        if t.get("public_slug") or t["_id"] in viewer_tree_ids:
            trees.append(
                UserTreeSummary(
                    id=str(t["_id"]),
                    name=t["name"],
                    is_public=bool(t.get("public_slug")),
                    public_slug=t.get("public_slug"),
                )
            )

    is_self = viewer is not None and viewer["_id"] == target["_id"]
    base = serialize_user(target, include_email=is_self)
    return UserProfileOut(**base.model_dump(), trees=trees)
