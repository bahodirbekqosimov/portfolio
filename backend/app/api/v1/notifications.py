from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from app.api.deps import CurrentUser, SessionDep
from app.api.v1.blog import PUBLISHED
from app.core.notifications import user_id_from_unsubscribe_token
from app.models import BlogPost, User
from app.models.base import utcnow
from app.schemas.notifications import NotificationItem, NotificationSettings, NotificationsOut, UnsubscribeOut

router = APIRouter(prefix="/notifications", tags=["notifications"])

LIMIT = 20


@router.get("/", response_model=NotificationsOut)
async def my_notifications(user: CurrentUser, session: SessionDep):
    """Qo'ng'iroqcha: oxirgi chop etilgan postlar. Qo'ng'iroqcha oxirgi ochilgandan (yoki ro'yxatdan
    o'tilgandan) keyin chiqqanlari `unread`."""
    since = user.notifications_seen_at or user.created_at
    posts = await session.scalars(
        select(BlogPost).where(PUBLISHED).order_by(BlogPost.published_at.desc(), BlogPost.id.desc()).limit(LIMIT)
    )
    unread = await session.scalar(select(func.count()).select_from(BlogPost).where(PUBLISHED, BlogPost.published_at > since))
    return NotificationsOut(
        unread=unread or 0,
        items=[
            NotificationItem(
                title=post.title, slug=post.slug, published_at=post.published_at, unread=post.published_at > since
            )
            for post in posts
        ],
    )


@router.post("/seen/", status_code=status.HTTP_204_NO_CONTENT)
async def mark_seen(user: CurrentUser, session: SessionDep):
    """Qo'ng'iroqcha ochildi: hozirgacha chiqqan postlar endi "yangi" emas."""
    user.notifications_seen_at = utcnow()
    await session.commit()


@router.put("/settings/", response_model=NotificationSettings)
async def update_settings(payload: NotificationSettings, user: CurrentUser, session: SessionDep):
    """Yangi postlar haqida email kelsinmi."""
    user.notify_new_posts = payload.notify_new_posts
    await session.commit()
    return NotificationSettings(notify_new_posts=user.notify_new_posts)


@router.post("/unsubscribe/", response_model=UnsubscribeOut)
async def unsubscribe(session: SessionDep, token: Annotated[str, Query(max_length=64)]):
    """Xatdagi havoladan (login shart emas): yangi post xatlari to'xtaydi. Pochta dasturlarining bir
    bosishli "Unsubscribe" tugmasi ham shu manzilga POST yuboradi (RFC 8058)."""
    user_id = user_id_from_unsubscribe_token(token)
    user = await session.get(User, user_id) if user_id is not None else None
    if user is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This unsubscribe link is not valid.")
    user.notify_new_posts = False
    await session.commit()
    return UnsubscribeOut()
