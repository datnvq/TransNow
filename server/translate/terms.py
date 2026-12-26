"""Từ do người dùng quy định: tìm trong phụ đề, và kiểm tra bản dịch có dùng không."""
import re

from .prompts import DENSE

LETTER = r"[^\W" + DENSE.pattern[1:]  # chữ Hàn, Trung, Nhật hay dính liền với từ tiếng Anh: "GPU를"


def used(text: str, terms: list[dict]) -> dict[str, str]:
    """Những từ có trong câu. Từ dài được xét trước, để "machine learning" không bị tính thêm là "learning"."""
    found = set()
    for term in sorted(terms, key=lambda t: -len(t["from"])):
        text, count = _pattern(term["from"]).subn("\0", text)
        if count:
            found.add(term["from"])
    return {t["from"]: t["to"] or t["from"] for t in terms if t["from"] in found}


def missing(reply: str, wanted: dict[str, str]) -> bool:
    reply = _plain(reply)
    return any(_plain(target) not in reply for target in wanted.values())


def _plain(text: str) -> str:
    return " ".join(text.split()).casefold()


def _pattern(source: str) -> re.Pattern:
    if not re.search(r"\w", source):
        return re.compile(r"(?!)")  # chỉ có dấu thì không phải từ
    body = r"\s+".join(_word(word) for word in source.split())
    if DENSE.search(source):
        return re.compile(body, re.IGNORECASE)  # các tiếng này viết liền, không có ranh giới từ
    return re.compile(rf"(?<!{LETTER}){body}(?:s|es)?(?!{LETTER})", re.IGNORECASE)


def _word(word: str) -> str:
    """Phụ đề tự động bỏ dấu chấm: "dr strange". Riêng "U.S." mà bỏ chấm thì phải viết hoa, kẻo nhầm với "us"."""
    if not re.search(r"(?<!\w\w)\.", word):
        return re.escape(word).replace(r"\.", r"\.?")
    plain = word.replace(".", "")
    return rf"(?:{re.escape(word)}|(?-i:{re.escape(plain.upper())}))" if plain else re.escape(word)
