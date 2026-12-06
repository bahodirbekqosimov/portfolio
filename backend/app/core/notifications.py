"""Yangi post chop etilganda obunachilarga email; obunani bekor qilish kaliti.

Xat post BIRINCHI marta chop etilganda bir marta yuboriladi (published_at aynan shunda yoziladi),
qayta yoqilgan yoki tahrirlangan post uchun qayta yuborilmaydi.
"""

import hashlib
import hmac
import logging
import re
from urllib.parse import quote

from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.email import NewPostEmail, Recipient, send_new_post_emails
from app.models import BlockType, BlogPost, PostBlock, User

logger = logging.getLogger("uvicorn.error")

_EMOJI = re.compile(r":e\d{1,9}:")
_LINK = re.compile(r"\[([^\]\n]+)\]\([^)\s]+\)")


def unsubscribe_token(user_id: int) -> str:
    """"12.<imzo>": havola o'zgartirilsa (boshqa id) imzo mos kelmaydi."""
    signature = hmac.new(settings.secret_key.encode(), f"unsubscribe:{user_id}".encode(), hashlib.sha256)
    return f"{user_id}.{signature.hexdigest()[:32]}"


def user_id_from_unsubscribe_token(token: str) -> int | None:
    user_id, _, _ = token.partition(".")
    if not (token.isascii() and user_id.isdigit()) or len(user_id) > 18:  # "²" ham isdigit(), shuning uchun isascii
        return None
    return int(user_id) if hmac.compare_digest(unsubscribe_token(int(user_id)).encode(), token.encode()) else None


def excerpt(text: str, limit: int = 220) -> str:
    """Post matnining boshidan qisqa parcha: emoji kodlari olib tashlanadi, havolalardan matni qoladi."""
    plain = " ".join(_EMOJI.sub("", _LINK.sub(r"\1", text)).split())
    return plain if len(plain) <= limit else plain[: limit - 1].rsplit(" ", 1)[0] + "…"


async def notify_new_post(post_id: int) -> int:
    """Fon vazifasi: chop etilgan post haqida obunachilarga xat yuboradi. Yuborilganlar sonini qaytaradi."""
    try:
        async with SessionLocal() as session:
            post = await session.get(BlogPost, post_id)
            if post is None or post.published_at is None:
                return 0
            first_text = await session.scalar(
                select(PostBlock.text)
                .where(PostBlock.post_id == post_id, PostBlock.type == BlockType.text)
                .order_by(PostBlock.position)
                .limit(1)
            )
            users = list(
                await session.scalars(
                    select(User).where(
                        User.notify_new_posts,
                        User.is_verified,
                        User.is_active,
                        User.is_banned.is_(False),
                        User.is_admin.is_(False),
                    )
                )
            )
            site = settings.site_url.rstrip("/")
            mail = NewPostEmail(
                title=post.title, excerpt=excerpt(first_text or ""), url=f"{site}/blog/{quote(post.slug)}"
            )
            recipients = [
                Recipient(
                    email=user.email,
                    name=user.name,
                    unsubscribe_url=f"{site}/unsubscribe?token={quote(unsubscribe_token(user.id))}",
                    one_click_url=f"{site}/api/v1/notifications/unsubscribe/?token={quote(unsubscribe_token(user.id))}",
                )
                for user in users
            ]
        return await send_new_post_emails(mail, recipients)
    except Exception:  # fon vazifasi: xato saytni buzmasin, faqat logga yozilsin
        logger.exception("Post %s haqida xat yuborib bo'lmadi", post_id)
        return 0
