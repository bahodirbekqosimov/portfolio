"""Standart emojilarni Unicode bo'limlariga (Smileys, Animals, Flags...) ajratish.

Emoji rasmining fayl nomida uning kodi bor: `emojis/grinning-face_1f600.png` → 1F600 → "Smileys & Emotion".
Kod → bo'lim va Unicode tartibi jadvali: app/assets/emoji_groups.json (scripts/build_emoji_groups.py yasaydi).
O'zimiz yuklagan rasmlarda (uploads/...) kod yo'q: ular bo'limsiz qoladi, admin o'zi joylaydi.
"""

import json
import re
from dataclasses import dataclass
from functools import cache
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Emoji, EmojiSection

DATA = Path(__file__).resolve().parent.parent / "assets" / "emoji_groups.json"
_CODE = re.compile(r"_([0-9a-f]{1,6}(?:-[0-9a-f]{1,6})*)$")


@cache
def _table() -> tuple[list[str], dict[str, int]]:
    data = json.loads(DATA.read_text(encoding="utf-8"))
    return data["groups"], data["emoji"]


def standard_groups() -> list[str]:
    return list(_table()[0])


def _lookup(image: str) -> int | None:
    """Fayl nomidagi kod bo'yicha jadval qiymati (bo'lim * 10000 + Unicode tartibi)."""
    match = _CODE.search(Path(image).stem.lower())
    if not match:
        return None
    codes = match.group(1).split("-")
    table = _table()[1]
    for variant in (codes, [code for code in codes if code != "fe0f"]):
        found = table.get("-".join(format(int(code, 16), "x") for code in variant))
        if found is not None:
            return found
    return None


def standard_group(image: str) -> str | None:
    """"emojis/grinning-face_1f600.png" → "Smileys & Emotion". Kodi yo'q yoki noma'lum bo'lsa None."""
    value = _lookup(image)
    return None if value is None else _table()[0][value // 10000]


def picker_order(emoji: Emoji) -> tuple[int, int]:
    """Emojilar tartibi: standartlari Unicode klaviatura tartibida, o'zimiz yuklaganlar oxirida (qo'shilgan tartibda)."""
    value = _lookup(emoji.image)
    return (0, value % 10000) if value is not None else (1, emoji.id)


@dataclass(frozen=True, slots=True)
class AutoSortResult:
    sorted: int  # bo'limga joylangan emojilar
    unmatched: int  # bo'limsiz qolganlar (o'zimiz yuklagan rasmlar)
    sections_created: int


async def auto_sort(session: AsyncSession) -> AutoSortResult:
    """Bo'limi yo'q standart emojilarni Unicode bo'limiga qo'yadi, kerakli bo'limlar bo'lmasa yaratadi.

    Admin qo'lda tanlagan bo'limlarga tegmaydi, shuning uchun qayta ishga tushirish xavfsiz.
    Commit qilmaydi: chaqirgan joy qiladi.
    """
    unsorted = list(await session.scalars(select(Emoji).where(Emoji.section_id.is_(None)).order_by(Emoji.id)))
    planned = [(emoji, standard_group(emoji.image)) for emoji in unsorted]
    needed = {group for _, group in planned if group}

    sections = {section.name.lower(): section for section in await session.scalars(select(EmojiSection))}
    last = await session.scalar(select(func.max(EmojiSection.position)))
    position = -1 if last is None else last
    created = 0
    for group in standard_groups():  # yangi bo'limlar Unicode tartibida qo'shiladi
        if group in needed and group.lower() not in sections:
            position += 1
            sections[group.lower()] = EmojiSection(name=group, position=position)
            session.add(sections[group.lower()])
            created += 1
    await session.flush()

    sorted_count = 0
    for emoji, group in planned:
        if group:
            emoji.section_id = sections[group.lower()].id
            sorted_count += 1
    return AutoSortResult(sorted=sorted_count, unmatched=len(planned) - sorted_count, sections_created=created)
