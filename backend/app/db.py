from bson import ObjectId
from bson.errors import InvalidId
from fastapi import HTTPException
from pymongo import ASCENDING, AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase

from app.config import get_settings

_client: AsyncMongoClient | None = None
_db: AsyncDatabase | None = None


async def connect(uri: str | None = None, db_name: str | None = None) -> AsyncDatabase:
    global _client, _db
    settings = get_settings()
    _client = AsyncMongoClient(uri or settings.mongodb_uri, tz_aware=True)
    _db = _client[db_name or settings.mongodb_db]
    await ensure_indexes(_db)
    return _db


async def close() -> None:
    global _client, _db
    if _client is not None:
        await _client.close()
    _client = None
    _db = None


def get_db() -> AsyncDatabase:
    if _db is None:
        raise RuntimeError("Database is not connected")
    return _db


async def ensure_indexes(db: AsyncDatabase) -> None:
    await db.users.create_index("firebase_uid", unique=True)
    await db.users.create_index("email")
    await db.trees.create_index("owner_id")
    await db.trees.create_index("public_slug", unique=True, sparse=True)
    await db.nodes.create_index([("tree_id", ASCENDING)])
    await db.nodes.create_index("linked_user_id")
    await db.invitations.create_index("token", unique=True)
    await db.invitations.create_index([("email", ASCENDING), ("status", ASCENDING)])


def oid(value: str) -> ObjectId:
    """Parse a path id, turning malformed ids into a 404 rather than a 500."""
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Not found")
