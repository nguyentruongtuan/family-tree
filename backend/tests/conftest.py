import os
import tempfile

os.environ["AUTH_DEV_MODE"] = "true"
os.environ["UPLOAD_DIR"] = tempfile.mkdtemp(prefix="family-tree-uploads-")
os.environ.setdefault("MONGODB_URI", "mongodb://localhost:27017")

import httpx  # noqa: E402
import pytest  # noqa: E402

from app import db  # noqa: E402
from app.main import create_app  # noqa: E402

TEST_DB = "family_tree_test"


@pytest.fixture(scope="session")
async def app():
    await db.connect(db_name=TEST_DB)
    yield create_app(use_lifespan=False)
    await db.get_db().client.drop_database(TEST_DB)
    await db.close()


@pytest.fixture(autouse=True)
async def clean(app):
    for name in await db.get_db().list_collection_names():
        await db.get_db()[name].delete_many({})


def auth(uid: str, email: str, name: str = "") -> dict[str, str]:
    return {"Authorization": f"Bearer dev:{uid}:{email}:{name}"}


@pytest.fixture
async def client(app):
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


ALICE = auth("alice", "alice@example.com", "Alice")
BOB = auth("bob", "bob@example.com", "Bob")
CAROL = auth("carol", "carol@example.com", "Carol")
