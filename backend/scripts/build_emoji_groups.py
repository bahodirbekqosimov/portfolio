"""Unicode emoji-test.txt → app/assets/emoji_groups.json: emoji kodi → Unicode bo'limi va tartibi.

Jadvaldagi qiymat: bo'lim_raqami * 10000 + Unicode ro'yxatidagi o'rni (klaviaturalardagi standart tartib).

Standart emojilarni bo'limlarga avtomatik ajratish (`python -m app.cli sort-emojis` va admin paneldagi
"Auto-sort" tugmasi) shu jadvaldan foydalanadi. Yangi Unicode versiyasi chiqsa:

    curl -LO https://unicode.org/Public/emoji/latest/emoji-test.txt
    python scripts/build_emoji_groups.py emoji-test.txt
"""

import json
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "app" / "assets" / "emoji_groups.json"

# Bo'limlar emoji tanlash oynasida shu tartibda chiqadi.
GROUPS = [
    "Smileys & Emotion",
    "People & Body",
    "Animals & Nature",
    "Food & Drink",
    "Travel & Places",
    "Activities",
    "Objects",
    "Symbols",
    "Flags",
]
# "Component" (teri rangi, soch turlari) alohida bo'lim emas: odamlar bilan birga turadi.
ALIASES = {"Component": "People & Body"}


def key(codes: list[str]) -> str:
    """["0023", "FE0F", "20E3"] → "23-fe0f-20e3" (fayl nomlaridagi kabi: kichik harf, boshidagi nolsiz)."""
    return "-".join(format(int(code, 16), "x") for code in codes)


def build(source: Path) -> dict:
    version = ""
    group = 0
    position = 0
    table: dict[str, int] = {}
    for line in source.read_text(encoding="utf-8").splitlines():
        if line.startswith("# Version:"):
            version = line.split(":", 1)[1].strip()
        elif line.startswith("# group:"):
            name = line.split(":", 1)[1].strip()
            group = GROUPS.index(ALIASES.get(name, name))  # yangi guruh paydo bo'lsa: ValueError
        elif line.strip() and not line.startswith("#"):
            codes = line.split(";", 1)[0].split()
            position += 1
            value = group * 10000 + position
            table.setdefault(key(codes), value)
            # FE0F (emoji ko'rinish belgisi)siz yozilgan nomlar ham topilsin
            table.setdefault(key([c for c in codes if c.upper() != "FE0F"]), value)
    return {
        "source": f"Unicode emoji-test.txt, version {version}",
        "license": "Derived from Unicode data files. © Unicode, Inc. See https://www.unicode.org/terms_of_use.html",
        "groups": GROUPS,
        "emoji_value": "group index * 10000 + position in Unicode's order",
        "emoji": table,
    }


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Ishlatish: python scripts/build_emoji_groups.py emoji-test.txt")
    data = build(Path(sys.argv[1]))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{OUT.name}: {len(data['emoji'])} ta kod, {data['source']}")
