from datetime import datetime

from pydantic import BaseModel


class NotificationItem(BaseModel):
    title: str
    slug: str
    published_at: datetime
    unread: bool


class NotificationsOut(BaseModel):
    unread: int
    items: list[NotificationItem]


class NotificationSettings(BaseModel):
    notify_new_posts: bool


class UnsubscribeOut(BaseModel):
    ok: bool = True
