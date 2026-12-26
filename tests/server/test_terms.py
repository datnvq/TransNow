import time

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


@pytest.mark.parametrize("source, text, found", [
    ("U.S.", "Let us go home", False),
    ("U.S.", "In the U.S. today", True),
    ("U.S.", "In the US today", True),
    ("I.T.", "Do you like it?", False),
    (".NET", "My net income rose", False),
    (".NET", "We use .NET here", True),
    ("Node.js", "we use nodejs here", True),
    ("Python", "我用Python写代码", True),
    ("GPU", "GPU를 사용합니다", True),
    ("React", "Reactを使う", True),
    ("act", "Reactを使う", False),
])
def test_dots_and_neighbouring_scripts(source, text, found):
    assert bool(used(text, [t(source, "x")])) == found


def test_a_run_of_dots_is_not_slow():
    start = time.perf_counter()
    used("." * 600, [t("." * 59 + "a")])
    assert time.perf_counter() - start < 0.5
