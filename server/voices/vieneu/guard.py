"""Giới hạn độ dài, phát hiện câu ngắn bị nói thêm, và ghép các đoạn âm thanh.

Trích từ VieNeu-TTS 3.9.1, Copyright 2025-2026 Pham Nguyen Ngoc Bao, Apache License 2.0 (xem LICENSE, NOTICE).
TransNow đã sửa: chỉ giữ phần chạy ONNX trên CPU với giọng có sẵn, bỏ các tùy chọn không dùng.
"""
import re
from typing import Tuple

import numpy as np

# Khoảng nghỉ TỐI THIỂU (giây) giữa hai chunk tuỳ RANH GIỚI đã cắt: ngắt đoạn
# (xuống dòng) nghỉ dài nhất, hết câu (.!?) nghỉ vừa, ngắt trong câu (,;: hoặc cắt cưỡng
# bức) nghỉ ngắn. Đây là khoảng nghỉ THẬT nghe được (im lặng đuôi chunk trước +
# zeros chèn + im lặng đầu chunk sau): ``join`` giữ nguyên audio
# model sinh và chỉ chèn zeros khi tổng im lặng ở khe chưa đủ con số này; đuôi
# tự nhiên dài hơn thì giữ nguyên.
# Giá trị hiện tại theo khoảng nghỉ model TỰ sinh khi cả câu nằm trong một chunk
# (đo trên 23 preset v3 Turbo, 09/2026): phẩy ~0.30–0.45 s, hết câu ~0.50–0.65 s.
V3_GAP_SILENCE = {"para": 0.70, "sentence": 0.50, "minor": 0.30}

EDGE_THRESH_DB = -45.0   # ngưỡng "có tiếng" trên envelope mean|x| cửa sổ 10 ms
# Trần số frame audio hợp lý cho MỘT chunk theo độ dài phoneme.
# Đo trên dữ liệu fine-tune nội bộ (129,790 rows, 2026-08):
# frames/ký-tự-phoneme p50=0.53, p99=1.10, p99.9=1.50; trần 24 + 2.0*len phủ
# 99.9915% rows (11/129,790 vượt). Row rất ngắn có ratio cao vì chi phí cố định
# (bin len<15: max 25 frames) — phần đó nằm trong slack. Chunk ngắn (1-2 từ) hay
# bắn trượt stop token rồi "nói thêm" — trần này cắt cụt phần bịa thay vì để
# chạy hết MAX_FRAMES (300); chunk dài bình thường có trần > 300 nên không
# bị ảnh hưởng. Markup (<en>…</en>, <|emotion_k|>) chiếm ký tự nhưng không tốn
# frame nên bị loại trước khi đo.
MAX_FRAMES_PER_PHONE = 2.0
_FRAME_CAP_SLACK = 24            # frame trừ hao cho lead-in / chi phí cố định
_FRAME_MARKUP_RE = re.compile(r"<\|emotion_\d+\|>|</?en>")


def edge_silence(
    wav: np.ndarray, sr: int, thresh_db: float = EDGE_THRESH_DB, win_s: float = 0.01
) -> Tuple[int, int]:
    """``(lead, tail)``: số mẫu im lặng ở đầu và cuối ``wav`` (envelope mean|x| theo
    cửa sổ ``win_s``, dưới ``thresh_db`` là im lặng). Wav toàn im lặng -> ``(len, 0)``."""
    n_samp = int(wav.size)
    win = max(1, int(win_s * sr))
    n_win = n_samp // win
    if n_win == 0:
        return n_samp, 0
    env = np.abs(wav[: n_win * win]).reshape(n_win, win).mean(1)
    above = np.flatnonzero(env > 10 ** (thresh_db / 20))
    if not above.size:
        return n_samp, 0
    return int(above[0]) * win, n_samp - (int(above[-1]) + 1) * win


def pause_pad_samples(prev_wav: np.ndarray, next_wav: np.ndarray, sr: int, pause_s: float) -> int:
    """Số mẫu zeros cần chèn giữa ``prev_wav`` và ``next_wav`` để khoảng nghỉ THẬT
    (im lặng đuôi trước + zeros + im lặng đầu sau) đạt ``pause_s``; 0 nếu đã đủ."""
    lead_prev, tail = edge_silence(prev_wav, sr)
    if lead_prev == prev_wav.size:          # prev toàn im lặng
        tail = prev_wav.size
    lead, _ = edge_silence(next_wav, sr)
    return max(0, int(pause_s * sr) - tail - lead)


# Codec chạy 12.5 frame/giây. Chunk rất ngắn thì công thức tuyến tính theo phoneme
# vẫn quá hào phóng ("chào" -> 40 frame = 3.2s toàn phần bịa), nên chặn thêm một
# trần theo SỐ TIẾNG (âm tiết): 13 frame (~1s) cho 1 tiếng, +5 frame mỗi tiếng
# thêm, áp cho chunk <= SYLLABLE_CAP_MAX_SYL tiếng. Đếm theo âm tiết chứ KHÔNG
# theo số từ: "notification" là một từ nhưng 5 âm tiết, đọc gần 1s — trần 13
# frame cố định cho "một từ" sẽ cắt cụt nó (xem syllable_count). Đo chunk ngắn
# (2026-09): 1 tiếng 6-9 frame, 2 tiếng 6-10, 3-4 tiếng 12-15 — trần này còn dư
# >= 1.5x. Không áp khi có emotion cue (tiếng cười/thở dài tốn frame thật).
SINGLE_WORD_MAX_FRAMES = 13      # trần cho chunk 1 tiếng (~1s @ 12.5 frame/s)
SYLLABLE_CAP_PER_EXTRA = 5       # +frame cho mỗi tiếng thêm
SYLLABLE_CAP_MAX_SYL = 4         # chunk dài hơn dùng công thức theo phoneme
_SINGLE_WORD_MAX_PHONES = 24     # phoneme tối đa hợp lý cho MỘT tiếng


def is_cue_only(phonemes: str) -> bool:
    """Chunk chỉ gồm emotion cue ("[cười]", "[thở dài]"...), không có tiếng nào."""
    ph = phonemes or ""
    return "<|emotion_" in ph and not any(ch.isalpha() for ch in _FRAME_MARKUP_RE.sub("", ph))


def max_frames(phonemes: str) -> int:
    """Số frame TỐI ĐA hợp lý cho chunk có chuỗi ``phonemes`` này."""
    stripped = _FRAME_MARKUP_RE.sub("", phonemes or "")
    eff_len = len(stripped)
    cap = _FRAME_CAP_SLACK + int(np.ceil(MAX_FRAMES_PER_PHONE * eff_len))
    if is_cue_only(phonemes):
        # Cue đứng một mình: đo 48 lần sinh (2026-09) tiếng cười / thở dài / hắng
        # giọng tự nhiên dài 5-12 frame; ca trượt EOS nhảy thẳng lên 19-60 frame.
        # Xử lý như chunk 1 tiếng: trần ~1s, chạm trần => sinh lại (check).
        return min(cap, SINGLE_WORD_MAX_FRAMES)
    if "<|emotion_" not in (phonemes or ""):
        syl = max(1, syllable_count(phonemes))      # chuỗi rỗng / không nguyên âm -> coi như 1 tiếng
        # Một "tiếng" dài bất thường (> _SINGLE_WORD_MAX_PHONES phoneme mỗi tiếng) là
        # do normalize dính chữ, không phải tiếng thật -> để công thức thường lo.
        if syl <= SYLLABLE_CAP_MAX_SYL and eff_len <= _SINGLE_WORD_MAX_PHONES * syl:
            cap = min(cap, SINGLE_WORD_MAX_FRAMES + SYLLABLE_CAP_PER_EXTRA * (syl - 1))
    return cap


# Chunk 1-3 tiếng thỉnh thoảng bắn trượt stop token rồi bịa thêm một từ cho
# "trọn câu" ("Được." -> "Được không?", "Vâng." -> "Vâng khi tại."). Đo 160 chunk
# ngắn trên GPU (2026-09): ~3-6% chunk bị, gần như chỉ ở chunk <= 2 tiếng. Xác suất
# EOS không báo trước và mã codec "im lặng" cũng xuất hiện ở khoảng nghỉ giữa tiếng,
# nên không chặn được TRONG vòng lặp sinh; thay vào đó sinh xong thì đếm số cụm
# năng lượng: một tiếng = một cụm, nhiều cụm hơn số tiếng => bịa => sinh lại.
BABBLE_MAX_SYLLABLES = 3       # chỉ kiểm chunk có <= N tiếng (dài hơn thì cụm dính nhau, không đếm được)
MAX_RETRIES = 2
_BURST_THRESH_DB = -18.0       # cụm = RMS trên ngưỡng này so với RMS đỉnh (hơi thở ~ -25 dB không tính)
_BURST_MIN_GAP_MS = 60         # hai cụm cách nhau dưới mức này là một cụm (phụ âm đầu bật hơi)
_BURST_MIN_MS = 30

# ɚ ɝ  nguyên âm r-colored (computer, fire, hour, bird — giọng Mỹ)
# ᵻ ᵿ  nguyên âm giảm eSpeak dùng cho âm tiết không nhấn (director -> dᵻɹˈɛktɚ)
# Thiếu bốn ký hiệu này thì cả một âm tiết biến mất khỏi phép đếm. Tiếng Việt
# không dùng ký hiệu nào trong số đó nên bổ sung không đụng tới tiếng Việt.
_IPA_VOWELS = set("aeiouyæɐɑɒɔəɘɛɜɤɯɵøœʉʊʌɪɨɚɝᵻᵿ")


def syllable_count(phonemes: str) -> int:
    """Số tiếng (âm tiết) ước lượng từ chuỗi phoneme SEA-G2P.

    Tiếng Việt: mỗi từ là một tiếng. Từ tiếng Anh (<en>) có thể nhiều âm tiết
    nên đếm theo số cụm nguyên âm ('sˈækaɪ' -> 2). Markup và dấu câu bị loại.
    """
    stripped = _FRAME_MARKUP_RE.sub("", phonemes or "")
    total = 0
    for tok in stripped.split():
        # Nhóm nguyên âm mới chỉ bắt đầu sau một PHỤ ÂM thật; dấu dài (ː), dấu nhấn
        # (ˈ ˌ) và số thanh điệu không tách nhóm — 'kwˈaːɜ' (quá) là MỘT tiếng dù
        # 'ɜ' ở đây là ký hiệu thanh sắc chứ không phải nguyên âm.
        groups, in_v, consonant_seen = 0, False, True
        for ch in tok:
            if ch in _IPA_VOWELS:
                if not in_v and consonant_seen:
                    groups += 1
                in_v, consonant_seen = True, False
            elif ch in "ːˈˌ" or ch.isdigit():
                # Dấu nhấn đứng TRƯỚC âm tiết mà nó nhấn, nên một dấu nhấn xuất
                # hiện SAU khi token đã có cụm nguyên âm là ranh giới âm tiết —
                # kể cả khi không có phụ âm nào chen giữa:
                #   kɹiːˈeɪt (create)   iː | ˈeɪ        -> 2, trước đây đếm 1
                #   kəmpjˈuːɾɚ          ə | ˈuː | ɾɚ    -> 3, trước đây đếm 2
                #   ɹˈeɪdɪˌoʊ (radio)   ˈeɪ | dɪ | ˌoʊ  -> 3, trước đây đếm 2
                # Điều kiện groups > 0 giữ tiếng Việt nguyên vẹn: sea-g2p đặt
                # đúng MỘT dấu nhấn cho mỗi tiếng và luôn TRƯỚC cụm nguyên âm
                # đầu tiên (bˈaːɜw, kwˈaːɜ), lúc đó groups vẫn bằng 0.
                if ch in "ˈˌ" and groups > 0:
                    in_v, consonant_seen = False, True
                else:
                    in_v = False
            else:
                in_v, consonant_seen = False, True
        if any(ch.isalpha() for ch in tok):
            total += max(1, groups)
    return total


def count_speech_bursts(wav: np.ndarray, sr: int) -> int:
    """Số cụm năng lượng (xấp xỉ số tiếng) trong một waveform mono."""
    wav = np.asarray(wav, dtype=np.float32).reshape(-1)
    hop = max(1, int(sr * 0.010))
    n = len(wav) // hop
    if n == 0:
        return 0
    env = np.sqrt((wav[: n * hop].reshape(n, hop) ** 2).mean(axis=1))
    peak = float(env.max())
    if peak <= 1e-6:
        return 0
    on = env > peak * (10 ** (_BURST_THRESH_DB / 20))
    min_gap = max(1, _BURST_MIN_GAP_MS // 10)
    min_len = max(1, _BURST_MIN_MS // 10)
    bursts, start, last_on = [], None, None
    for i, o in enumerate(on):
        if o:
            if start is None:
                start = i
            elif i - last_on > min_gap:          # gap dài hơn ngưỡng -> cụm mới
                bursts.append((start, last_on)); start = i
            last_on = i
    if start is not None:
        bursts.append((start, last_on))
    return sum(1 for a, b in bursts if (b - a + 1) >= min_len)


def check(wav: np.ndarray, sr: int, phonemes: str, cap_frames: int, n_frames: int) -> tuple[bool, int, int, int]:
    """-> (suspect, syllables, bursts, n_frames) cho MỘT chunk vừa sinh.

    Chỉ xét chunk <= BABBLE_MAX_SYLLABLES tiếng, không có emotion cue. Nghi "nói
    thêm" khi: số cụm âm > số tiếng, HOẶC chunk <= 2 tiếng chạy tới sát trần frame
    (đo A/B 720 chunk: mọi ca bịa thêm từ đều là chunk 1 tiếng ở 12-13/13 frame,
    chunk 1 tiếng bình thường EOS ở 6-9 frame).
    """
    if is_cue_only(phonemes):
        # Không đếm cụm được (một tràng cười là nhiều cụm) — chỉ dùng luật chạm trần.
        return n_frames >= cap_frames - 1, 0, 0, n_frames
    syl = syllable_count(phonemes)
    if syl == 0 or syl > BABBLE_MAX_SYLLABLES or "<|emotion_" in (phonemes or ""):
        return False, syl, 0, 0
    bursts = count_speech_bursts(wav, sr)
    hit_cap = syl <= 2 and n_frames >= cap_frames - 1
    return (bursts > syl) or hit_cap, syl, bursts, n_frames


def is_better(new, old) -> bool:
    """Bản sinh lại ``new`` có đáng thay ``old`` không (tuple từ check)."""
    (n_bad, _, n_b, n_len), (o_bad, _, o_b, o_len) = new, old
    if n_bad != o_bad:
        return not n_bad
    return n_b < o_b or (n_b == o_b and n_len < o_len)


def join(chunks: list[np.ndarray], gaps: list[str], sr: int) -> np.ndarray:
    """Ghép các đoạn. Giữ nguyên âm thanh, chỉ chèn phần im lặng còn thiếu."""
    parts = [chunks[0]]
    for before, after, gap in zip(chunks, chunks[1:], gaps):
        parts.append(np.zeros(pause_pad_samples(before, after, sr, V3_GAP_SILENCE[gap]), dtype=np.float32))
        parts.append(after)
    return np.concatenate(parts)
