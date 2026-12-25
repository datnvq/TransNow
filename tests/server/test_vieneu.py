import hashlib
import re

import numpy as np
import pytest

from server.config import ROOT, VOICE_FILES
from server.install import missing_files
from server.voices.vieneu import guard, text

RATE = 48_000
needs_model = pytest.mark.skipif(bool(missing_files(VOICE_FILES)), reason="chưa tải giọng đọc")


def tone(ms, level=0.3):
    return (level * np.sin(np.arange(RATE * ms // 1000) * 0.03)).astype(np.float32)


def test_numbers_are_read_as_words():
    chunks, gaps = text.split("Tốn 25% lúc 10:30.")
    assert gaps == [] and len(chunks) == 1
    assert "hai mươi lăm" in chunks[0] and not re.search(r"\d", chunks[0])


def test_paragraphs_and_long_sentences_become_several_chunks():
    chunks, gaps = text.split("Đoạn một nói về dữ liệu.\nĐoạn hai nói về mô hình máy học.")
    assert len(chunks) == 2 and gaps == ["para"]
    chunks, gaps = text.split("chúng ta cần chia nhỏ công việc này ra " * 20)
    assert len(gaps) == len(chunks) - 1 >= 2
    assert max(map(len, chunks)) <= text.MAX_CHARS + 15


def test_very_short_chunks_are_joined():
    assert len(text.split("Vâng.\nHôm nay chúng ta học về hàm trong Python.")[0]) == 1


def test_nothing_to_say():
    assert text.split("") == ([], [])
    assert text.split(" \n ") == ([], [])


def test_phonemes_keep_sound_cues():
    assert "<|emotion_1|>" in text.phonemes("Tôi không biết [cười] nữa.")
    assert text.phonemes("Xin chào.").endswith(".")


def test_short_phrases_get_a_tight_length_limit():
    one, long = text.phonemes("Vâng."), text.phonemes("Hôm nay chúng ta học cách viết một hàm đơn giản.")
    assert guard.max_frames(one) == 13
    assert guard.max_frames(long) > 60


def test_extra_words_after_a_short_phrase_are_noticed():
    one = text.phonemes("Vâng.")
    said_more = np.concatenate([tone(200), np.zeros(RATE // 5, np.float32), tone(200)])
    assert guard.check(said_more, RATE, one, 13, 8)[0]
    assert not guard.check(tone(200), RATE, one, 13, 8)[0]


def test_join_only_adds_the_silence_that_is_missing():
    a, b = tone(200), tone(200)
    assert len(guard.join([a, b], ["para"], RATE)) == pytest.approx(len(a) + len(b) + 0.7 * RATE, abs=RATE // 50)
    quiet_end = np.concatenate([a, np.zeros(RATE, np.float32)])
    assert len(guard.join([quiet_end, b], ["para"], RATE)) == len(quiet_end) + len(b)


def test_license_travels_with_the_code():
    folder = ROOT / "server" / "voices" / "vieneu"
    assert "Apache License" in (folder / "LICENSE").read_text(encoding="utf-8")
    assert "Pham Nguyen Ngoc Bao" in (folder / "NOTICE").read_text(encoding="utf-8")


def test_nothing_needs_the_original_package():
    assert "vieneu" not in (ROOT / "requirements.txt").read_text(encoding="utf-8")
    for file in (ROOT / "server").rglob("*.py"):
        source = file.read_text(encoding="utf-8")
        assert not re.search(r"^\s*(from|import) (vieneu|huggingface_hub)", source, re.M), file.name


@needs_model
def test_pinned_voice_files_match_this_machine():
    for d in VOICE_FILES:
        with open(d.path, "rb") as file:
            assert hashlib.file_digest(file, "sha256").hexdigest() == d.sha256, d.path.name


@needs_model
def test_voice_is_the_same_as_the_original_vieneu():
    """Âm thanh của VieNeu 3.9.1 gốc, ghi ngày 25/12/2026 với cùng hạt ngẫu nhiên."""
    from server.voices.vieneu.engine import VieNeu

    voice = VieNeu(threads=4)
    assert len(voice.voices()) == 25
    np.random.seed(100)
    samples = voice.speak("Xin chào.", "Trúc Ly")
    assert len(samples) == 38400
    np.random.seed(104)
    samples = voice.speak("Hôm nay chúng ta sẽ học cách viết một hàm đơn giản trong Python.", "Trúc Ly")
    assert len(samples) == 138240
    with pytest.raises(ValueError):
        voice.speak("a", "không có")
