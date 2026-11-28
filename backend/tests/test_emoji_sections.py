from app.core.emoji_sections import standard_group
from tests.conftest import API

SECTIONS = f"{API}/admin/emoji_sections/"


def test_standard_group_reads_the_code_from_the_file_name():
    assert standard_group("emojis/grinning-face_1f600.png") == "Smileys & Emotion"
    assert standard_group("emojis/waving-hand-medium-skin-tone_1f44b-1f3fd.png") == "People & Body"
    assert standard_group("emojis/flag-uzbekistan_1f1fa-1f1ff.png") == "Flags"
    # Unicode writes 0023, file names write 23; FE0F may be missing from the name
    assert standard_group("emojis/keycap-digit-one_31-fe0f-20e3.png") == "Symbols"
    assert standard_group("emojis/copyright_a9-fe0f.png") == "Symbols"
    assert standard_group("emojis/red-heart_2764-fe0f.png") == "Smileys & Emotion"
    assert standard_group("emojis/red-heart_2764.png") == "Smileys & Emotion"
    # own uploads have no code
    assert standard_group("uploads/5da667e703774faaa836c5e63459d211.png") is None
    assert standard_group("uploads/my_cafe.png") is None


async def _emoji(client, headers, name, image, **extra):
    response = await client.post(f"{API}/admin/emojis/", json={"name": name, "image": image, **extra}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


async def test_sections_crud_and_order(client, admin_headers, make_user):
    football = (await client.post(SECTIONS, json={"name": "Football"}, headers=admin_headers)).json()
    animals = (await client.post(SECTIONS, json={"name": " Animals "}, headers=admin_headers)).json()
    assert (football["position"], animals["position"], animals["name"]) == (0, 1, "Animals")
    # names are unique, ignoring case
    assert (await client.post(SECTIONS, json={"name": "football"}, headers=admin_headers)).status_code == 409

    # reorder takes every id exactly once
    reorder = f"{SECTIONS}reorder/"
    response = await client.post(reorder, json={"ids": [animals["id"], football["id"]]}, headers=admin_headers)
    assert [s["name"] for s in response.json()] == ["Animals", "Football"]
    assert (await client.post(reorder, json={"ids": [animals["id"]]}, headers=admin_headers)).status_code == 422
    twice = {"ids": [animals["id"], animals["id"]]}
    assert (await client.post(reorder, json=twice, headers=admin_headers)).status_code == 422

    renamed = await client.patch(f"{SECTIONS}{football['id']}/", json={"name": "Sport"}, headers=admin_headers)
    assert renamed.json()["name"] == "Sport"
    clash = await client.patch(f"{SECTIONS}{football['id']}/", json={"name": "ANIMALS"}, headers=admin_headers)
    assert clash.status_code == 409

    public = (await client.get(f"{API}/emoji_sections/")).json()
    assert [s["name"] for s in public] == ["Animals", "Sport"]

    user = await make_user("reader@example.com")
    assert (await client.post(SECTIONS, json={"name": "X"}, headers=user)).status_code == 403
    assert (await client.get(SECTIONS, headers=user)).status_code == 403


async def test_emojis_move_between_sections(client, admin_headers):
    sport = (await client.post(SECTIONS, json={"name": "Sport"}, headers=admin_headers)).json()
    ball = await _emoji(client, admin_headers, "ball", "uploads/ball.png", section_id=sport["id"])
    goal = await _emoji(client, admin_headers, "goal", "uploads/goal.png")
    assert (ball["section_id"], goal["section_id"]) == (sport["id"], None)
    missing = {"name": "x", "image": "uploads/x.png", "section_id": 999}
    assert (await client.post(f"{API}/admin/emojis/", json=missing, headers=admin_headers)).status_code == 404

    moved = await client.post(
        f"{API}/admin/emojis/bulk_section/",
        json={"ids": [goal["id"], ball["id"]], "section_id": sport["id"]},
        headers=admin_headers,
    )
    assert moved.json() == {"updated": 2}
    assert (await client.get(SECTIONS, headers=admin_headers)).json()[0]["emojis_count"] == 2

    # section_id: null takes an emoji out of its section; fields left out keep their values
    patched = (await client.patch(f"{API}/admin/emojis/{ball['id']}/", json={"section_id": None}, headers=admin_headers)).json()
    assert (patched["section_id"], patched["name"], patched["is_active"]) == (None, "ball", True)

    public = {e["name"]: e["section_id"] for e in (await client.get(f"{API}/emojis/")).json()}
    assert public == {"ball": None, "goal": sport["id"]}

    # deleting a section keeps its emojis, unsorted
    assert (await client.delete(f"{SECTIONS}{sport['id']}/", headers=admin_headers)).status_code == 204
    public = {e["name"]: e["section_id"] for e in (await client.get(f"{API}/emojis/")).json()}
    assert public == {"ball": None, "goal": None}


async def test_auto_sort_puts_standard_emojis_into_unicode_sections(client, admin_headers):
    football = (await client.post(SECTIONS, json={"name": "Football"}, headers=admin_headers)).json()
    await _emoji(client, admin_headers, "grinning face", "emojis/grinning-face_1f600.png")
    await _emoji(client, admin_headers, "keycap digit one", "emojis/keycap-digit-one_31-fe0f-20e3.png")
    await _emoji(client, admin_headers, "flag: uzbekistan", "emojis/flag-uzbekistan_1f1fa-1f1ff.png")
    # chosen by hand: auto-sort must not move it
    await _emoji(client, admin_headers, "smiling face", "emojis/smiling-face_263a-fe0f.png", section_id=football["id"])
    await _emoji(client, admin_headers, "telegram", "uploads/3519ff577a0d41ad9573f1fead7068b6.png")

    result = (await client.post(f"{SECTIONS}auto_sort/", headers=admin_headers)).json()
    assert result == {"sorted": 3, "unmatched": 1, "sections_created": 3}

    sections = (await client.get(SECTIONS, headers=admin_headers)).json()
    # new sections go after the existing ones, in Unicode order
    assert [s["name"] for s in sections] == ["Football", "Smileys & Emotion", "Symbols", "Flags"]
    ids = {s["name"]: s["id"] for s in sections}
    emojis = {e["name"]: e["section_id"] for e in (await client.get(f"{API}/admin/emojis/", headers=admin_headers)).json()}
    assert emojis == {
        "grinning face": ids["Smileys & Emotion"],
        "keycap digit one": ids["Symbols"],
        "flag: uzbekistan": ids["Flags"],
        "smiling face": ids["Football"],
        "telegram": None,
    }

    again = (await client.post(f"{SECTIONS}auto_sort/", headers=admin_headers)).json()
    assert again == {"sorted": 0, "unmatched": 1, "sections_created": 0}


async def test_emojis_come_in_unicode_keyboard_order_with_own_uploads_last(client, admin_headers):
    # added in a mixed order, like the site's import
    await _emoji(client, admin_headers, "telegram", "uploads/3519ff577a0d41ad9573f1fead7068b6.png")
    await _emoji(client, admin_headers, "rock", "emojis/rock_1faa8.png")
    await _emoji(client, admin_headers, "flag: uzbekistan", "emojis/flag-uzbekistan_1f1fa-1f1ff.png")
    await _emoji(client, admin_headers, "globe showing europe-africa", "emojis/globe-showing-europe-africa_1f30d.png")
    await _emoji(client, admin_headers, "grinning face", "emojis/grinning-face_1f600.png")
    await _emoji(client, admin_headers, "arda guler", "uploads/5da667e703774faaa836c5e63459d211.png")

    expected = ["grinning face", "globe showing europe-africa", "rock", "flag: uzbekistan", "telegram", "arda guler"]
    assert [e["name"] for e in (await client.get(f"{API}/emojis/")).json()] == expected
    admin = (await client.get(f"{API}/admin/emojis/", headers=admin_headers)).json()
    assert [e["name"] for e in admin] == expected
