from tests.conftest import API


async def test_security_headers_on_api_and_media(client):
    response = await client.get(f"{API}/tags/")
    for header, value in {
        "x-content-type-options": "nosniff",
        "x-frame-options": "DENY",
        "referrer-policy": "strict-origin-when-cross-origin",
    }.items():
        assert response.headers[header] == value
    assert "default-src 'none'" in response.headers["content-security-policy"]
    # HSTS only over https
    assert "strict-transport-security" not in response.headers
    secure = await client.get(f"https://test{API}/tags/")
    assert secure.headers["strict-transport-security"].startswith("max-age=")


async def test_www_redirects_to_the_main_address(client):
    response = await client.get(f"{API}/tags/?a=1", headers={"host": "www.bahodirbek.uz"})
    assert response.status_code == 301
    assert response.headers["location"] == f"https://bahodirbek.uz{API}/tags/?a=1"
    assert (await client.get(f"{API}/tags/", headers={"host": "bahodirbek.uz"})).status_code == 200


async def test_api_json_is_gzipped(client, admin_headers):
    for number in range(40):  # big enough to be worth compressing
        await client.post(f"{API}/admin/tags/", json={"name": f"tag-number-{number}"}, headers=admin_headers)
    response = await client.get(f"{API}/admin/tags/", headers={**admin_headers, "accept-encoding": "gzip"})
    assert response.headers.get("content-encoding") == "gzip"
    assert len(response.json()) == 40
    # media is never gzipped
    media = await client.get("/media/nothing.png", headers={"accept-encoding": "gzip"})
    assert media.headers.get("content-encoding") != "gzip"
