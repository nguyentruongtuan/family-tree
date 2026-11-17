from tests.conftest import ALICE, BOB, CAROL

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


async def make_tree(client, headers=ALICE, name="Smith family"):
    r = await client.post("/api/trees", json={"name": name}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


async def add(client, tree_id, headers=ALICE, **body):
    r = await client.post(f"/api/trees/{tree_id}/nodes", json=body, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()


async def test_requires_auth(client):
    assert (await client.get("/api/me")).status_code == 401
    assert (await client.get("/api/me", headers={"Authorization": "Bearer nope"})).status_code == 401


async def test_me_created_on_first_request_and_editable(client):
    r = await client.get("/api/me", headers=ALICE)
    assert r.status_code == 200
    assert r.json()["display_name"] == "Alice"
    assert r.json()["email"] == "alice@example.com"

    r = await client.patch(
        "/api/me",
        json={"display_name": "Alice S.", "social_links": [{"label": "GitHub", "url": "https://github.com/a"}]},
        headers=ALICE,
    )
    assert r.json()["display_name"] == "Alice S."
    # a later sign-in does not overwrite the edited name
    assert (await client.get("/api/me", headers=ALICE)).json()["display_name"] == "Alice S."


async def test_tree_crud_and_node_fields(client):
    tree = await make_tree(client)
    dad = await add(
        client,
        tree["id"],
        name="John",
        age=60,
        email="John@Example.com",
        gender="male",
        social_links=[{"label": "Facebook", "url": "https://facebook.com/john"}],
    )
    assert dad["email"] == "john@example.com"
    assert dad["avatar_url"] is None  # no photo and no linked user -> placeholder

    mom = await add(client, tree["id"], name="Mary", spouse_ids=[dad["id"]])
    kid = await add(client, tree["id"], name="Tim", age=20, parent_ids=[dad["id"], mom["id"]])

    detail = (await client.get(f"/api/trees/{tree['id']}", headers=ALICE)).json()
    by_id = {n["id"]: n for n in detail["nodes"]}
    assert detail["tree"]["node_count"] == 3
    assert by_id[dad["id"]]["spouse_ids"] == [mom["id"]]  # spouse link mirrored
    assert sorted(by_id[kid["id"]]["parent_ids"]) == sorted([dad["id"], mom["id"]])

    # deleting a person removes references to them
    assert (await client.delete(f"/api/trees/{tree['id']}/nodes/{mom['id']}", headers=ALICE)).status_code == 204
    detail = (await client.get(f"/api/trees/{tree['id']}", headers=ALICE)).json()
    by_id = {n["id"]: n for n in detail["nodes"]}
    assert by_id[dad["id"]]["spouse_ids"] == []
    assert by_id[kid["id"]]["parent_ids"] == [dad["id"]]


async def test_relationship_validation(client):
    tree = await make_tree(client)
    a = await add(client, tree["id"], name="A")
    b = await add(client, tree["id"], name="B", parent_ids=[a["id"]])
    url = f"/api/trees/{tree['id']}/nodes/{a['id']}"
    # making a child of B the parent of A is a cycle
    r = await client.patch(url, json={"parent_ids": [b["id"]]}, headers=ALICE)
    assert r.status_code == 422
    r = await client.patch(url, json={"parent_ids": [a["id"]]}, headers=ALICE)
    assert r.status_code == 422
    other = await make_tree(client, name="Other")
    stranger = await add(client, other["id"], name="Stranger")
    r = await client.patch(url, json={"spouse_ids": [stranger["id"]]}, headers=ALICE)
    assert r.status_code == 422


async def test_other_users_cannot_see_or_edit(client):
    tree = await make_tree(client)
    assert (await client.get(f"/api/trees/{tree['id']}", headers=BOB)).status_code == 404
    r = await client.post(f"/api/trees/{tree['id']}/nodes", json={"name": "x"}, headers=BOB)
    assert r.status_code == 404
    assert (await client.get("/api/trees/not-an-id", headers=ALICE)).status_code == 404


async def test_invite_accept_links_node_and_grants_view(client):
    tree = await make_tree(client)
    node = await add(client, tree["id"], name="Bob", email="bob@example.com")
    r = await client.post(f"/api/trees/{tree['id']}/nodes/{node['id']}/invite", json={}, headers=ALICE)
    assert r.status_code == 201, r.text
    inv = r.json()
    assert inv["invite_url"].endswith(f"/invite/{inv['token']}")

    pending = (await client.get("/api/invitations", headers=BOB)).json()
    assert [i["token"] for i in pending] == [inv["token"]]

    # someone else can't accept with the link
    assert (await client.post(f"/api/invitations/{inv['token']}/accept", headers=CAROL)).status_code == 403

    r = await client.post(f"/api/invitations/{inv['token']}/accept", headers=BOB)
    assert r.status_code == 200, r.text
    bob_id = (await client.get("/api/me", headers=BOB)).json()["id"]
    assert r.json()["linked_user"]["id"] == bob_id

    # bob can now view, but not edit
    assert (await client.get(f"/api/trees/{tree['id']}", headers=BOB)).json()["tree"]["role"] == "member"
    r = await client.post(f"/api/trees/{tree['id']}/nodes", json={"name": "x"}, headers=BOB)
    assert r.status_code == 403
    assert [t["id"] for t in (await client.get("/api/trees", headers=BOB)).json()] == [tree["id"]]

    # invite can't be reused
    assert (await client.post(f"/api/invitations/{inv['token']}/accept", headers=BOB)).status_code == 410

    # profile of bob lists the tree to alice (a co-member)
    profile = (await client.get(f"/api/users/{bob_id}", headers=ALICE)).json()
    assert [t["id"] for t in profile["trees"]] == [tree["id"]]
    assert profile["email"] is None
    # and hides the private tree from anonymous visitors
    assert (await client.get(f"/api/users/{bob_id}")).json()["trees"] == []


async def test_avatar_fallback_order(client):
    tree = await make_tree(client)
    node = await add(client, tree["id"], name="Bob", email="bob@example.com")
    inv = (await client.post(f"/api/trees/{tree['id']}/nodes/{node['id']}/invite", json={}, headers=ALICE)).json()
    await client.post(f"/api/invitations/{inv['token']}/accept", headers=BOB)

    r = await client.post("/api/me/avatar", files={"file": ("a.png", PNG, "image/png")}, headers=BOB)
    assert r.status_code == 200, r.text
    user_avatar = r.json()["avatar_url"]

    detail = (await client.get(f"/api/trees/{tree['id']}", headers=ALICE)).json()
    assert detail["nodes"][0]["avatar_url"] == user_avatar  # falls back to the user's avatar

    r = await client.post(
        f"/api/trees/{tree['id']}/nodes/{node['id']}/photo",
        files={"file": ("p.png", PNG, "image/png")},
        headers=ALICE,
    )
    assert r.status_code == 200
    assert r.json()["avatar_url"] == r.json()["photo_url"] != user_avatar  # node photo wins
    assert (await client.get(r.json()["photo_url"])).status_code == 200


async def test_upload_rejects_non_images(client):
    tree = await make_tree(client)
    node = await add(client, tree["id"], name="X")
    url = f"/api/trees/{tree['id']}/nodes/{node['id']}/photo"
    r = await client.post(url, files={"file": ("x.png", b"not an image", "image/png")}, headers=ALICE)
    assert r.status_code == 415
    r = await client.post(url, files={"file": ("x.txt", b"hi", "text/plain")}, headers=ALICE)
    assert r.status_code == 415


async def test_public_link(client):
    tree = await make_tree(client)
    await add(client, tree["id"], name="John", email="john@example.com")
    shared = (await client.post(f"/api/trees/{tree['id']}/share", headers=ALICE)).json()
    slug = shared["public_slug"]
    assert shared["is_public"] and slug

    r = await client.get(f"/api/public/trees/{slug}")
    assert r.status_code == 200
    assert r.json()["nodes"][0]["name"] == "John"
    assert r.json()["nodes"][0]["email"] is None  # emails are not published

    await client.delete(f"/api/trees/{tree['id']}/share", headers=ALICE)
    assert (await client.get(f"/api/public/trees/{slug}")).status_code == 404
