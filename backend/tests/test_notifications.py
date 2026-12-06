import pytest

from app.core import notifications
from app.core.notifications import excerpt, unsubscribe_token
from tests.conftest import API


@pytest.fixture
def sent(monkeypatch):
    """Captures new-post emails instead of sending them."""
    calls = []

    async def fake_send(post, recipients):
        calls.append((post, recipients))
        return len(recipients)

    monkeypatch.setattr(notifications, "send_new_post_emails", fake_send)
    return calls


async def _me(client, headers):
    return (await client.get(f"{API}/users/me/", headers=headers)).json()


async def test_first_publish_emails_subscribers_once(client, admin_headers, make_user, make_post, sent):
    ali = await make_user("ali@example.com", name="Ali")
    vali = await make_user("vali@example.com", name="Vali")
    await client.put(f"{API}/notifications/settings/", json={"notify_new_posts": False}, headers=vali)

    draft = await make_post("Qoralama", status="draft", content=[{"type": "text", "text": "Salom :e1: [sayt](https://x.uz) dunyo"}])
    assert sent == []  # a draft sends nothing

    url = f"{API}/admin/blog_posts/{draft['id']}/"
    await client.patch(url, json={"status": "published"}, headers=admin_headers)
    assert len(sent) == 1
    post, recipients = sent[0]
    assert post.title == "Qoralama" and post.url.endswith("/blog/qoralama")
    assert post.excerpt == "Salom sayt dunyo"
    # only subscribed, verified, non-admin users
    assert [r.email for r in recipients] == ["ali@example.com"]
    assert recipients[0].name == "Ali"
    assert recipients[0].unsubscribe_url.endswith(f"/unsubscribe?token={unsubscribe_token((await _me(client, ali))['id'])}")

    # edits, unpublish and publish again: no second email
    await client.patch(url, json={"title": "Yangi nom"}, headers=admin_headers)
    await client.patch(url, json={"status": "draft"}, headers=admin_headers)
    await client.patch(url, json={"status": "published"}, headers=admin_headers)
    assert len(sent) == 1

    # a post created as published emails right away
    await make_post("Darhol chop etilgan")
    assert len(sent) == 2


async def test_unsubscribe_link(client, make_user):
    ali = await make_user("ali@example.com")
    me = await _me(client, ali)
    assert me["notify_new_posts"] is True

    token = unsubscribe_token(me["id"])
    bad = token[:-1] + ("0" if token[-1] != "0" else "1")
    for wrong in (bad, f"{me['id'] + 1}.{token.split('.')[1]}", "abc", ""):
        response = await client.post(f"{API}/notifications/unsubscribe/", params={"token": wrong})
        assert response.status_code in (400, 422), wrong
    assert (await _me(client, ali))["notify_new_posts"] is True

    # works without signing in, also as the one-click POST mail apps send
    response = await client.post(
        f"{API}/notifications/unsubscribe/", params={"token": token}, data={"List-Unsubscribe": "One-Click"}
    )
    assert response.status_code == 200
    assert (await _me(client, ali))["notify_new_posts"] is False

    # and can be switched back on from the profile
    response = await client.put(f"{API}/notifications/settings/", json={"notify_new_posts": True}, headers=ali)
    assert response.json() == {"notify_new_posts": True}


async def test_bell_counts_posts_published_since_last_look(client, admin_headers, make_user, make_post, sent):
    assert (await client.get(f"{API}/notifications/")).status_code == 401
    ali = await make_user("ali@example.com")
    first = await make_post("Birinchi")
    second = await make_post("Ikkinchi")
    await make_post("Qoralama", status="draft")

    bell = (await client.get(f"{API}/notifications/", headers=ali)).json()
    assert bell["unread"] == 2
    assert [(i["slug"], i["unread"]) for i in bell["items"]] == [(second["slug"], True), (first["slug"], True)]

    assert (await client.post(f"{API}/notifications/seen/", headers=ali)).status_code == 204
    bell = (await client.get(f"{API}/notifications/", headers=ali)).json()
    assert bell["unread"] == 0 and not any(i["unread"] for i in bell["items"])

    third = await make_post("Uchinchi")
    bell = (await client.get(f"{API}/notifications/", headers=ali)).json()
    assert bell["unread"] == 1 and bell["items"][0] == {**bell["items"][0], "slug": third["slug"], "unread": True}


def test_excerpt_is_short_plain_text():
    assert excerpt("Salom :e12: [bu yer](https://a.uz)\n\nyangi  qator") == "Salom bu yer yangi qator"
    long = excerpt("so'z " * 200, limit=50)
    assert len(long) <= 50 and long.endswith("…")


async def test_new_post_emails_go_out_over_one_connection(monkeypatch):
    import aiosmtplib

    from app.core import email as email_module
    from app.core.email import NewPostEmail, Recipient, send_new_post_emails

    events = []

    class FakeSMTP:
        def __init__(self, **kwargs):
            events.append(("init", kwargs["hostname"]))

        async def connect(self):
            events.append(("connect",))

        async def login(self, user, password):
            events.append(("login", user))

        async def send_message(self, message):
            if message["To"] == "bad@example.com":
                raise aiosmtplib.SMTPRecipientsRefused([])
            events.append(("send", message["To"], message["Subject"], message["List-Unsubscribe"],
                           message["List-Unsubscribe-Post"], message.get_body(("html",)).get_content()))
            return {}, "2.0.0 OK: queued as <test>"

        async def quit(self):
            events.append(("quit",))

    monkeypatch.setattr(email_module.aiosmtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(email_module.settings, "smtp_password", "secret")
    monkeypatch.setattr(email_module.settings, "smtp_user", "login@smtp.test")

    post = NewPostEmail(title="Hello <world>", excerpt="Short text", url="https://bahodirbek.uz/blog/hello")
    people = [
        Recipient("a@example.com", "Ali", "https://bahodirbek.uz/unsubscribe?token=1.x", "https://bahodirbek.uz/api/v1/notifications/unsubscribe/?token=1.x"),
        Recipient("bad@example.com", "Bad", "u2", "o2"),
        Recipient("c@example.com", "Cora", "u3", "o3"),
    ]
    assert await send_new_post_emails(post, people) == 2

    kinds = [e[0] for e in events]
    assert kinds == ["init", "connect", "login", "send", "send", "quit"]
    first = events[3]
    assert first[1] == "a@example.com" and first[2] == "New post: Hello <world>"
    assert first[3] == "<https://bahodirbek.uz/api/v1/notifications/unsubscribe/?token=1.x>"
    assert first[4] == "List-Unsubscribe=One-Click"
    html = first[5]
    assert "Hello &lt;world&gt;" in html and "https://bahodirbek.uz/blog/hello" in html
    assert "https://bahodirbek.uz/unsubscribe?token=1.x" in html


async def test_odd_unsubscribe_tokens_are_rejected_not_crashing(client):
    for token in ("1.é", "².x", "١.x", "1." + "a" * 60):
        response = await client.post(f"{API}/notifications/unsubscribe/", params={"token": token})
        assert response.status_code in (400, 422), token


def test_subject_stays_on_one_line():
    from app.core.email import NewPostEmail, Recipient, _new_post_message

    message = _new_post_message(
        NewPostEmail(title="Line one\nLine two\r\n", excerpt="", url="https://x.uz/blog/a"),
        Recipient("a@example.com", "Ali", "u", "o"),
    )
    assert message["Subject"] == "New post: Line one Line two"


async def test_one_rejected_message_or_a_dropped_connection_does_not_stop_the_rest(monkeypatch):
    import aiosmtplib

    from app.core import email as email_module
    from app.core.email import NewPostEmail, Recipient, send_new_post_emails

    events = []
    dropped = {"done": False}

    class FakeSMTP:
        def __init__(self, **kwargs):
            pass

        async def connect(self):
            events.append("connect")

        async def login(self, user, password):
            events.append("login")

        async def send_message(self, message):
            to = message["To"]
            if to == "limit@example.com":
                raise aiosmtplib.SMTPDataError(451, "rate limited")
            if to == "drop@example.com" and not dropped["done"]:
                dropped["done"] = True
                raise aiosmtplib.SMTPServerDisconnected("gone")
            events.append(f"sent:{to}")
            return {}, "2.0.0 OK: queued as <test>"

        async def quit(self):
            events.append("quit")

    monkeypatch.setattr(email_module.aiosmtplib, "SMTP", FakeSMTP)
    monkeypatch.setattr(email_module.settings, "smtp_password", "secret")
    people = [Recipient(f"{n}@example.com", n, "u", "o") for n in ("a", "limit", "drop", "z")]
    post = NewPostEmail(title="T", excerpt="", url="https://x.uz/blog/t")
    assert await send_new_post_emails(post, people) == 3
    assert events == [
        "connect", "login", "sent:a@example.com",
        "connect", "login", "sent:drop@example.com",
        "sent:z@example.com", "quit",
    ]
