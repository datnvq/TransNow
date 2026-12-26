import pytest

from server.translate.terms import missing, used


def t(source, target=""):
    return {"from": source, "to": target}


@pytest.mark.parametrize("text, terms, expected", [
    ("The Layers move.", [t("layer", "tầng")], {"layer": "tầng"}),
    ("A player.", [t("layer", "tầng")], {}),
    ("The gradient.", [t("gradient")], {"gradient": "gradient"}),
    ("dr strange is here", [t("Dr. Strange", "Bác sĩ Strange")], {"Dr. Strange": "Bác sĩ Strange"}),
    ("I like C++ a lot", [t("C++", "C cộng cộng")], {"C++": "C cộng cộng"}),
    ("I like C a lot", [t("C++", "C cộng cộng")], {}),
    ("a loss\n function", [t("loss function", "hàm mất mát")], {"loss function": "hàm mất mát"}),
    ("이것은 그래디언트입니다", [t("그래디언트", "gradient")], {"그래디언트": "gradient"}),
])
def test_finds_terms(text, terms, expected):
    assert used(text, terms) == expected


def test_longer_terms_win():
    terms = [t("learning", "học"), t("machine learning", "học máy")]
    assert used("Machine learning is fun", terms) == {"machine learning": "học máy"}
    assert used("learning machine learning", terms) == {"learning": "học", "machine learning": "học máy"}


@pytest.mark.parametrize("source", [".", "...", "(", "\\", " "])
def test_marks_alone_match_no_words(source):
    assert used("Hello there", [t(source, "x")]) == {}


def test_missing():
    assert not missing("Hàm  Mất mát tăng", {"loss": "hàm mất mát"})
    assert missing("Loss tăng", {"loss": "hàm mất mát"})
    assert not missing("Gì cũng được", {})
