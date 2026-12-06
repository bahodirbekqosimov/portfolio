from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from app.models import PostStatus
from app.schemas.blog import ContentBlockOut, TagOut
from app.schemas.common import MediaPathIn, MediaUrl, ORMModel, RequiredMediaPathIn, RequiredMediaUrl, TagName, Trimmed

Slug = Annotated[str, Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=255)]


class TextBlockIn(BaseModel):
    type: Literal["text"]
    text: Annotated[str, Field(min_length=1)]


class ImageBlockIn(BaseModel):
    """Postga yuklangan fayl bloki. Turi (rasm/video/audio/fayl) faylning o'zidan olinadi."""

    type: Literal["image", "video", "audio", "file"]
    media_id: int


ContentBlockIn = Annotated[TextBlockIn | ImageBlockIn, Field(discriminator="type")]


class PostCreate(BaseModel):
    """Yangi postda rasm bloklari bo'lmaydi: avval post, keyin media, so'ng content PATCH qilinadi."""

    title: Trimmed(255)
    slug: Slug | None = None
    image: MediaPathIn = None
    status: PostStatus = PostStatus.draft
    tags: list[TagName] = []
    content: list[TextBlockIn] = []


class PostUpdate(BaseModel):
    title: Trimmed(255) | None = None
    slug: Slug | None = None
    image: MediaPathIn = None
    status: PostStatus | None = None
    tags: list[TagName] | None = None
    content: list[ContentBlockIn] | None = None


class MediaOut(ORMModel):
    id: int
    url: RequiredMediaUrl = Field(validation_alias="file")
    alt_text: str | None
    kind: Literal["image", "video", "audio", "file"] = "image"
    mime: str | None = None
    size: int | None = None
    name: str | None = Field(default=None, validation_alias="original_name")
    autoplay: bool = False


class MediaUpdate(BaseModel):
    autoplay: bool


class PostAdminOut(BaseModel):
    id: int
    title: str
    slug: str
    image: MediaUrl
    status: PostStatus
    content: list[ContentBlockOut]
    tags: list[TagOut]
    media: list[MediaOut]
    views_count: int
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None


class PostAdminListItem(ORMModel):
    id: int
    title: str
    slug: str
    status: PostStatus
    views_count: int
    created_at: datetime
    published_at: datetime | None


class UploadOut(BaseModel):
    path: str
    url: str


class TagCreate(BaseModel):
    name: TagName


class EmojiCreate(BaseModel):
    name: Trimmed(50)
    image: RequiredMediaPathIn
    is_active: bool = True
    section_id: int | None = None


class EmojiUpdate(BaseModel):
    name: Trimmed(50) | None = None
    image: MediaPathIn = None
    is_active: bool | None = None
    section_id: int | None = Field(None, description="Bo'lim id'si; null yuborilsa emoji bo'limsiz qoladi.")


class EmojiBulkDeleteIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=5000, description="O'chiriladigan emoji id'lari.")


class EmojiBulkDeleteOut(BaseModel):
    deleted: int


class EmojiAdminOut(ORMModel):
    id: int
    name: str
    image: RequiredMediaUrl
    is_active: bool
    section_id: int | None


class EmojiBulkSectionIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=5000, description="Ko'chiriladigan emoji id'lari.")
    section_id: int | None = Field(description="Qaysi bo'limga; null — bo'limsiz.")


class EmojiBulkSectionOut(BaseModel):
    updated: int


class EmojiSectionAdminOut(BaseModel):
    id: int
    name: str
    position: int
    emojis_count: int


class EmojiSectionIn(BaseModel):
    name: Trimmed(50)


class EmojiSectionReorderIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500, description="Hamma bo'lim id'lari, yangi tartibda.")


class EmojiAutoSortOut(BaseModel):
    sorted: int
    unmatched: int
    sections_created: int


class UserAdminOut(ORMModel):
    id: int
    email: str
    name: str
    avatar: MediaUrl
    is_active: bool
    is_admin: bool
    is_verified: bool
    is_banned: bool
    ban_reason: str | None
    banned_at: datetime | None
    created_at: datetime


class BanIn(BaseModel):
    reason: Annotated[str | None, Field(max_length=500)] = None
    delete_comments: bool = False


class CommentAdminOut(BaseModel):
    id: int
    post_slug: str
    text: str
    user_id: int
    user_name: str
    is_deleted: bool
    deleted_reason: str | None
    complaints_count: int
    created_at: datetime


# ---------- Tarjima (blog yozishda) ----------
LanguageCode = Annotated[str, Field(pattern=r"^(auto|[a-z]{2,3}(-[A-Za-z]{2,4})?)$")]


class TranslateIn(BaseModel):
    text: Annotated[str, Field(min_length=1, max_length=5000)]
    source: LanguageCode = "auto"
    target: LanguageCode = "en"


class TranslateOut(BaseModel):
    text: str
    detected: str | None = None
