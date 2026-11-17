"""Image uploads stored on local disk and served under /uploads."""

import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.config import get_settings

URL_PREFIX = "/uploads/"
ALLOWED_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}
# Leading bytes for each allowed type, so a renamed non-image is rejected.
_MAGIC = {
    ".jpg": [b"\xff\xd8\xff"],
    ".png": [b"\x89PNG\r\n\x1a\n"],
    ".gif": [b"GIF87a", b"GIF89a"],
    ".webp": [b"RIFF"],
}


def upload_dir() -> Path:
    path = Path(get_settings().upload_dir)
    path.mkdir(parents=True, exist_ok=True)
    return path


async def save_image(file: UploadFile) -> str:
    settings = get_settings()
    ext = ALLOWED_TYPES.get(file.content_type or "")
    if ext is None:
        raise HTTPException(415, "Upload a JPEG, PNG, WebP or GIF image")
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, f"Image must be at most {settings.max_upload_bytes // (1024 * 1024)} MB")
    if not any(data.startswith(m) for m in _MAGIC[ext]) or (ext == ".webp" and data[8:12] != b"WEBP"):
        raise HTTPException(415, "File content is not a valid image")
    name = f"{uuid.uuid4().hex}{ext}"
    (upload_dir() / name).write_bytes(data)
    return URL_PREFIX + name


def delete_image(url: str | None) -> None:
    if not url or not url.startswith(URL_PREFIX):
        return
    name = url.removeprefix(URL_PREFIX)
    if "/" in name or name.startswith("."):
        return
    (upload_dir() / name).unlink(missing_ok=True)
