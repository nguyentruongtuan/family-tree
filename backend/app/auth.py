"""Firebase ID-token verification and the current-user dependency.

The frontend signs users in with Firebase (Google, Facebook, email/password) and sends
the resulting ID token as `Authorization: Bearer <token>`. We verify it here and keep a
local `users` document keyed by the Firebase uid.
"""

from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Annotated, Any

import firebase_admin
from fastapi import Depends, Header, HTTPException, status
from firebase_admin import auth as fb_auth
from firebase_admin import credentials
from pymongo import ReturnDocument

from app.config import get_settings
from app.db import get_db


@dataclass
class TokenClaims:
    uid: str
    email: str | None
    name: str | None
    picture: str | None


_firebase_app: firebase_admin.App | None = None


def _get_firebase_app() -> firebase_admin.App:
    global _firebase_app
    if _firebase_app is None:
        settings = get_settings()
        cred = (
            credentials.Certificate(settings.firebase_credentials_file)
            if settings.firebase_credentials_file
            else None
        )
        options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
        _firebase_app = firebase_admin.initialize_app(cred, options=options)
    return _firebase_app


def _verify_dev_token(token: str) -> TokenClaims:
    # Format: dev:<uid>:<email>:<name>  (only accepted when AUTH_DEV_MODE=true)
    parts = token.split(":", 3)
    if len(parts) < 3 or not parts[1]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid dev token")
    return TokenClaims(
        uid=parts[1],
        email=parts[2] or None,
        name=parts[3] if len(parts) > 3 and parts[3] else None,
        picture=None,
    )


def verify_token(token: str) -> TokenClaims:
    settings = get_settings()
    if settings.auth_dev_mode and token.startswith("dev:"):
        return _verify_dev_token(token)
    try:
        decoded = fb_auth.verify_id_token(token, app=_get_firebase_app())
    except Exception:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid or expired token")
    return TokenClaims(
        uid=decoded["uid"],
        email=decoded.get("email"),
        name=decoded.get("name"),
        picture=decoded.get("picture"),
    )


async def upsert_user(claims: TokenClaims) -> dict[str, Any]:
    """Create the local user on first sign-in; refresh provider fields on later ones.

    Fields the user can edit themselves (display_name, avatar_url) are only seeded on
    insert so a profile edit isn't overwritten by the provider on the next request.
    """
    now = datetime.now(UTC)
    email = claims.email.lower() if claims.email else None
    return await get_db().users.find_one_and_update(
        {"firebase_uid": claims.uid},
        {
            "$set": {"email": email, "provider_photo_url": claims.picture, "last_seen_at": now},
            "$setOnInsert": {
                "display_name": claims.name or (email.split("@")[0] if email else "New user"),
                "avatar_url": None,
                "bio": None,
                "social_links": [],
                "created_at": now,
            },
        },
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )


def _extract_bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        return None
    return token


async def current_user(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any]:
    token = _extract_bearer(authorization)
    if token is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return await upsert_user(verify_token(token))


async def optional_user(authorization: Annotated[str | None, Header()] = None) -> dict[str, Any] | None:
    token = _extract_bearer(authorization)
    if token is None:
        return None
    return await upsert_user(verify_token(token))


CurrentUser = Annotated[dict[str, Any], Depends(current_user)]
OptionalUser = Annotated[dict[str, Any] | None, Depends(optional_user)]
