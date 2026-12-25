"""Chữ tiếng Việt thành các đoạn ngắn, rồi thành ký hiệu âm.

Trích từ VieNeu-TTS 3.9.1, Copyright 2025-2026 Pham Nguyen Ngoc Bao, Apache License 2.0 (xem LICENSE, NOTICE).
TransNow đã sửa: chỉ giữ phần chạy ONNX trên CPU với giọng có sẵn, bỏ các tùy chọn không dùng.
"""
import functools
import re
from typing import List, Optional, Tuple

from sea_g2p import SEAPipeline, punc_norm

MAX_CHARS = 256
MIN_CHARS = 20

# Một "từ" để đóng gói chunk: coi NGUYÊN một thẻ <en>...</en> là một token không
# thể tách (thẻ chứa khoảng trắng như "<en>u s d</en>" sẽ vỡ nếu .split() theo
# space). Dùng khi chia text ĐÃ normalize (có chèn <en>) thành chunk.
RE_TOKEN_KEEP_EN = re.compile(r'<en>.*?</en>|\S+', re.IGNORECASE | re.DOTALL)


def _tokenize_keep_en(s: str) -> List[str]:
    """Tách ``s`` thành token, giữ NGUYÊN mỗi cụm ``<en>...</en>``."""
    return RE_TOKEN_KEEP_EN.findall(s)

RE_MINOR_PUNCT  = re.compile(r'(?<=[\,\;\:\-\–\—])\s+')
# Dấu kết câu nằm BÊN TRONG một cặp ngoặc/trích dẫn KHÔNG phải ranh giới câu:
#   Có phải ... kiểu như: "Rồi sao nữa? Mình phải làm đến bao giờ?", đúng không anh?
# là MỘT câu, không phải ba. Cắt theo regex thuần (RE_SENTENCE_END) sẽ vỡ câu này
# thành mảnh, mảnh cuối ", đúng không anh?" mở đầu bằng dấu phẩy — không phải câu.
#
# Cố tình BỎ nháy đơn ' và ’ khỏi danh sách: chúng trùng với dấu lược trong
# "don't" / "l’ordre", sẽ mở ngoặc mà không bao giờ đóng và nuốt phần còn lại.
_OPEN_TO_CLOSE = {
    '(': ')', '[': ']', '{': '}',
    '“': '”', '‘': '’', '«': '»', '‹': '›', '「': '」', '『': '』',
}
_OPENERS = frozenset(_OPEN_TO_CLOSE)
_CLOSERS = frozenset(_OPEN_TO_CLOSE.values())
_SYMMETRIC_QUOTE = '"'   # cùng một ký tự vừa mở vừa đóng -> dùng cờ bật/tắt
_SENT_END_CHARS  = frozenset('.!?…')
# Dấu đóng bám NGAY SAU dấu kết câu vẫn thuộc về câu đó: `bao giờ?"` , `(thế à!)`
_TRAILING_CLOSE = _CLOSERS | frozenset('"\'’”')


def _scan_sentences(text: str, quote_aware: bool = True) -> Tuple[List[str], bool]:
    """Quét ``text`` một lượt, cắt ở dấu ``.!?…`` KHÔNG nằm trong ngoặc/trích dẫn.

    Trả ``(sentences, balanced)``; ``balanced=False`` nghĩa là văn bản có ngoặc/
    nháy lệch (thiếu dấu đóng) — caller nên quét lại với ``quote_aware=False``.
    """
    sentences: List[str] = []
    n = len(text)
    start = i = 0
    depth = 0          # độ sâu ngoặc ( [ { “ « …
    in_quote = False   # đang trong "…" (nháy kép thẳng, đối xứng)

    while i < n:
        ch = text[i]
        if quote_aware and ch == _SYMMETRIC_QUOTE:
            in_quote = not in_quote
        elif quote_aware and ch in _OPENERS:
            depth += 1
        elif quote_aware and ch in _CLOSERS:
            if depth:
                depth -= 1
        elif ch in _SENT_END_CHARS and depth == 0 and not in_quote:
            j = i + 1
            while j < n and text[j] in _SENT_END_CHARS:   # nuốt "?!", "..."
                j += 1
            while j < n and text[j] in _TRAILING_CLOSE:   # nuốt dấu đóng bám sau
                j += 1
            # Chỉ là ranh giới câu khi theo sau là khoảng trắng hoặc hết văn bản;
            # nhờ vậy "3.5 triệu" / "8.30 sáng" không bị cắt.
            if j >= n or text[j].isspace():
                sentences.append(text[start:j])
                start = i = j
                continue
            i = j
            continue
        i += 1

    if start < n:
        sentences.append(text[start:])

    return [s.strip() for s in sentences if s.strip()], (depth == 0 and not in_quote)


def split_into_sentences(text: str) -> List[str]:
    """Tách ``text`` thành câu, KHÔNG cắt bên trong ngoặc/trích dẫn.

    Dùng trên text THÔ (trước normalize): normalizer của sea-g2p xoá sạch mọi dấu
    ngoặc (``"…"`` -> ``,``), nên sau normalize thì không còn cách nào phân biệt
    dấu ``?`` kết câu với dấu ``?`` trong câu trích dẫn.

    Nếu văn bản có ngoặc lệch (thiếu dấu đóng) thì quét lại bỏ qua ngoặc, để một
    dấu nháy lạc không nuốt toàn bộ phần còn lại thành một câu khổng lồ.
    """
    if not text:
        return []
    sentences, balanced = _scan_sentences(text, quote_aware=True)
    if not balanced:
        sentences, _ = _scan_sentences(text, quote_aware=False)
    return sentences

_CONN_WORDS = frozenset(
    "và nhưng hoặc song rồi nên vì nếu khi để do bởi".split()
)
# Cặp hai từ là MỘT từ nối: cắt trước cả cặp. Cặp cũng là luật CHẶN — không cắt
# lọt vào giữa cặp ("sau | khi") hay ngay sau từ đầu cặp ("cho | đến khi").
_CONN_PAIRS = frozenset([
    ("sau", "khi"), ("trước", "khi"), ("trong", "khi"), ("mỗi", "khi"),
    ("đến", "khi"), ("tới", "khi"), ("cho", "nên"), ("cho", "đến"),
    ("bởi", "vì"), ("nếu", "như"), ("tuy", "nhiên"), ("thế", "nhưng"),
    ("vì", "vậy"), ("vì", "thế"), ("do", "đó"), ("sau", "đó"),
])
_CONN_STRIP = "\"'“”‘’()[]«»…"


def _conn_key(token: str) -> str:
    return token.strip(_CONN_STRIP).lower()

# Trần ký tự của chunk là TƯƠNG ĐỐI, không cứng: phần dư sau điểm cắt mà quá
# ngắn (<= slack ký tự, tính cả dấu câu liền) thì gộp luôn vào chunk trước dù
# vượt trần. Ví dụ trần 128: "...tiêu diệt sinh lực đối" | "phương." -> mảnh
# "phương." 7 ký tự gộp về trước thành chunk 135 ký tự, thay vì đứng riêng rồi
# bị dán vào câu sau ("phương. Tuy nhiên, ..."). Slack 15 với trần thông thường
# (>= 120); trần bé thì thu theo tỉ lệ (max_chars // 8) để không nới quá tay.
CHUNK_TAIL_SLACK = 15


def _tail_slack(max_chars: int) -> int:
    return min(CHUNK_TAIL_SLACK, max_chars // 8)


def _fits(cur_len: int, add_len: int, max_chars: int) -> bool:
    """``add_len`` ký tự nối thêm (cách 1 dấu cách) vào chunk dài ``cur_len`` có
    vừa không: vừa trần, hoặc phần thêm đủ ngắn để hưởng slack."""
    total = cur_len + 1 + add_len if cur_len else add_len
    slack = _tail_slack(max_chars)
    return total <= max_chars or (add_len <= slack and total <= max_chars + slack)

# Từ mà normalizer dùng để đọc số. Cắt giữa hai từ này là cắt ngang một con số
# ("…đến hai nghìn | không trăm ba mươi mốt"). "năm"/"ba"/"tư" cũng là từ thường —
# chặn thừa một chút còn hơn xẻ đôi năm 2031.
_NUMBER_WORDS = frozenset(
    "không một mốt hai ba bốn tư năm lăm sáu bảy tám chín mười mươi trăm nghìn ngàn "
    "triệu tỷ tỉ linh lẻ phẩy chấm".split()
)


def _is_number_word(token: str) -> bool:
    key = _conn_key(token)
    return key in _NUMBER_WORDS or key.isdigit()


def _span_len(words: List[str], start: int, end: int) -> int:
    """Độ dài ``" ".join(words[start:end])``."""
    if end <= start:
        return 0
    return sum(len(w) for w in words[start:end]) + (end - start - 1)


def _balanced_cut(words: List[str], start: int, target: float, max_chars: int, min_left: int) -> int:
    """Chọn ``end`` sao cho ``words[start:end]`` <= ``max_chars`` và dài GẦN
    ``target`` nhất. Ưu tiên cắt trước từ nối (``_CONN_WORDS``/``_CONN_PAIRS``,
    mảnh trái >= ``min_left``); không có thì ranh giới từ gần đích nhất, miễn
    không lọt giữa cặp từ nối và không xẻ đôi một con số. Không còn chỗ hợp lệ
    (một token khổng lồ, chuỗi cặp chồng lấn) thì cắt sát trần, lùi khỏi cặp."""
    best_nat = best_plain = None
    end_cap = start + 1
    for j in range(start + 1, len(words)):
        left = _span_len(words, start, j)
        if left > max_chars:
            break
        end_cap = j
        key, prev = _conn_key(words[j]), _conn_key(words[j - 1])
        nxt = _conn_key(words[j + 1]) if j + 1 < len(words) else ""
        d = abs(left - target)
        inside_pair = (prev, key) in _CONN_PAIRS
        natural = (key in _CONN_WORDS or (key, nxt) in _CONN_PAIRS) and prev not in _CONN_WORDS
        if natural and not inside_pair and left >= min_left and (best_nat is None or d < best_nat[0]):
            best_nat = (d, j)
        plain_ok = not inside_pair and not (_is_number_word(words[j - 1]) and _is_number_word(words[j]))
        if plain_ok and (best_plain is None or d < best_plain[0]):
            best_plain = (d, j)
    if best_nat is not None:
        return best_nat[1]
    if best_plain is not None:
        return best_plain[1]
    end = end_cap
    while end > start + 1 and (_conn_key(words[end - 1]), _conn_key(words[end])) in _CONN_PAIRS:
        end -= 1
    return end


def _split_long_part(part: str, max_chars: int) -> List[str]:
    """Cắt một mảnh dài quá ``max_chars`` (không còn dấu ngắt nào để bám) thành
    các mảnh <= ``max_chars`` theo TỪ, chia ĐỀU: biết trước cần
    ``k = ceil(len / max_chars)`` mảnh thì mỗi mảnh nhắm ``len / k`` ký tự và
    cắt ở điểm hợp lệ gần đích nhất (xem :func:`_balanced_cut`). Trước đây là
    greedy — đổ đầy sát trần rồi phần dư đứng riêng — nên 304 ký tự thành
    251 + 53, và điểm cắt "gần trần" thường trúng chỗ tệ: từ nối duy nhất bị
    từ chối vì mảnh trái chưa đủ nửa trần, rồi cắt cưỡng bức xẻ đôi
    "hai nghìn | không trăm ba mươi mốt".

    Từ nối chỉ được nhận khi mảnh trái >= ``max_chars // 3`` (từng là ``// 2``;
    một mệnh đề 85 ký tự vẫn là mệnh đề, còn con số bị cắt đôi thì không phải
    tiếng nói). Phần dư cuối ngắn hơn slack (``_tail_slack``) vẫn gộp vào mảnh
    trước dù vượt trần (trần tương đối). Token ``<en>...</en>`` luôn nguyên vẹn."""
    words = _tokenize_keep_en(part)
    min_left = max_chars // 3
    pieces: List[str] = []
    start = 0
    while start < len(words):
        rest = _span_len(words, start, len(words))
        if rest <= max_chars:
            pieces.append(" ".join(words[start:]))
            break
        # Trần tương đối: phần dư sau chỗ đầy trần mà chỉ là một mẩu ("phương.")
        # thì gộp luôn, không để mảnh vụn đứng riêng (xem ``_fits``).
        full = start + 1
        while full < len(words) and _span_len(words, start, full + 1) <= max_chars:
            full += 1
        if _fits(_span_len(words, start, full), _span_len(words, full, len(words)), max_chars):
            pieces.append(" ".join(words[start:]))
            break
        n_pieces = -(-rest // max_chars)          # ceil
        end = _balanced_cut(words, start, rest / n_pieces, max_chars, min_left)
        pieces.append(" ".join(words[start:end]))
        start = end
    return pieces


def pack_sentences_into_chunks(sentences: List[str], max_chars: int = 256) -> List[str]:
    """Đóng gói các CÂU đã cho thành chunk ~<= ``max_chars`` (greedy, giữ thứ tự).

    Câu dài hơn ``max_chars`` mới bị cắt phụ — trước theo dấu ngắt trong câu
    (``,;:``), sau cùng mới theo từ (ưu tiên cắt trước từ nối, xem
    :func:`_split_long_part`).

    Trần là TƯƠNG ĐỐI: câu/mảnh nối thêm ngắn hơn ``_tail_slack(max_chars)`` (15
    ký tự với trần thường) thì vẫn gộp vào chunk đang mở dù vượt trần bấy nhiêu —
    tránh mảnh vụn kiểu "phương." đứng riêng rồi bị dán sang câu sau.
    """
    final_chunks: List[str] = []
    buffer = ""

    for sentence in sentences:
        sentence = sentence.strip()
        if not sentence:
            continue

        if len(sentence) > max_chars:
            if buffer:
                final_chunks.append(buffer)
                buffer = ""

            sub_parts = RE_MINOR_PUNCT.split(sentence)
            for part in sub_parts:
                part = part.strip()
                if not part:
                    continue
                if _fits(len(buffer), len(part), max_chars):
                    buffer = (buffer + ' ' + part) if buffer else part
                else:
                    if buffer:
                        final_chunks.append(buffer)
                    buffer = part
                    if len(buffer) > max_chars:
                        pieces = _split_long_part(buffer, max_chars)
                        final_chunks.extend(pieces[:-1])
                        buffer = pieces[-1] if pieces else ""
        else:
            if buffer and not _fits(len(buffer), len(sentence), max_chars):
                final_chunks.append(buffer)
                buffer = sentence
            else:
                buffer = (buffer + ' ' + sentence) if buffer else sentence

    if buffer:
        final_chunks.append(buffer)

    return [c.strip() for c in final_chunks if c.strip()]


def _classify_gap(chunk: str) -> str:
    """Phân loại ranh giới NGAY SAU ``chunk`` dựa trên dấu câu cuối: hết câu
    (``.!?``) -> ``"sentence"``; còn lại (``,;:`` hoặc cắt cưỡng bức giữa câu)
    -> ``"minor"``. Ranh giới ``"para"`` (ngắt đoạn) do ``split`` gán riêng."""
    c = chunk.rstrip()
    return "sentence" if c and c[-1] in ".!?" else "minor"
# Tách đoạn theo newline — dùng để normalize theo từng đoạn (ranh giới tự nhiên)
# trước khi chia chunk, giữ input cho regex backtracking ở mức an toàn.
RE_NEWLINE_SPLIT = re.compile(r"[\r\n]+")
# ---------------------------------------------------------------------------
# Inline non-verbal cues (emotion tokens) — v3 Turbo emotion checkpoint
# ---------------------------------------------------------------------------
# The emotion checkpoint was trained with three non-verbal cues embedded directly
# in the PHONEME stream as special tokens. In the *text* they appear as bracketed
# tags; phonemization must leave them as the matching <|emotion_k|> token instead
# of spelling the bracketed words out. The mapping + spacing reproduce the
# training data (cột `phones`) EXACTLY.
#
#   [chuckle]      / [cười]       -> <|emotion_1|>  (cười)
#   [sigh]         / [thở dài]    -> <|emotion_2|>  (thở dài)
#   [clear throat] / [hắng giọng] -> <|emotion_3|>  (hắng giọng)
_EMOTION_TAG_TO_K = {
    "chuckle": 1, "cười": 1, "cuoi": 1,
    "sigh": 2, "thở dài": 2, "tho dai": 2,
    "clear throat": 3, "hắng giọng": 3, "hang giong": 3,
}
# Split on a [bracketed tag] or an already-resolved <|emotion_k|> token.
_EMOTION_SPLIT_RE = re.compile(r"(\[[^\]]+\]|<\|emotion_\d+\|>)")
# Punctuation that stays attached to the preceding emotion token (no space),
# mirroring the training phones, e.g. "... <|emotion_2|>. ...".
_ATTACHING_PUNCT = set(".,!?;:…)]}\"'’”")


def _emotion_tag_token(tag: str) -> Optional[str]:
    """Map a raw ``[tag]`` / ``<|emotion_k|>`` string to its ``<|emotion_k|>`` form.

    Returns ``None`` for an unrecognized bracketed span (caller phonemizes it as
    ordinary text).
    """
    t = tag.strip()
    if t.startswith("<|"):
        return t  # already an explicit emotion token — pass through unchanged
    inner = t[1:-1].strip().lower()  # drop the surrounding [ ]
    k = _EMOTION_TAG_TO_K.get(inner)
    return f"<|emotion_{k}|>" if k is not None else None


def _normalize_sentence_keep_cues(sentence: str, normalizer) -> str:
    """Normalize MỘT câu, giữ nguyên inline emotion cue thành ``<|emotion_k|>``."""
    if "[" not in sentence and "<|emotion_" not in sentence:
        return normalizer.normalize(sentence, punc_norm=False)
    parts = []
    for i, part in enumerate(_EMOTION_SPLIT_RE.split(sentence)):
        if i % 2 == 1:                       # emotion tag
            tok = _emotion_tag_token(part)
            parts.append(tok if tok is not None else part)
        elif part.strip():
            parts.append(normalizer.normalize(part, punc_norm=False))
    return " ".join(p for p in parts if p)

_EMOTION_TOKEN_RE = re.compile(r"<\|emotion_\d+\|>")


def _effective_len(chunk: str) -> int:
    """Độ dài "đọc được" của chunk: emotion token chiếm ký tự nhưng không phải chữ."""
    return len(_EMOTION_TOKEN_RE.sub("", chunk).strip())


def _merge_short_chunks(
    chunks: list[str], gaps: list[str], min_chars: int
) -> tuple[list[str], list[str]]:
    """Gộp chunk ngắn hơn ``min_chars`` vào chunk kề, cập nhật ``gaps`` tương ứng.

    Chunk 1-2 từ (thường là dòng tiêu đề/thoại cụt sau khi tách theo newline) đứng
    một mình làm model AR thiếu điều kiện text, stop token bắn trượt -> ảo giác.
    Gộp ưu tiên: ranh giới KHÔNG phải ngắt đoạn trước, rồi hàng xóm ngắn hơn, rồi
    bên phải (tiêu đề dính vào nội dung theo sau nghe tự nhiên hơn). Khi buộc phải
    gộp xuyên ngắt đoạn, khoảng nghỉ ``para`` 0.35s của ranh giới đó nhường chỗ cho
    ngắt câu do dấu chấm quyết định — đánh đổi có chủ đích để tránh ảo giác.

    Chunk gộp có thể vượt ``max_chars`` tối đa ``min_chars + 1`` ký tự. Chunk đơn
    độc (toàn văn bản quá ngắn) giữ nguyên — trần frame theo phoneme lo phần đó.
    """
    while len(chunks) > 1:
        short = [i for i, c in enumerate(chunks) if _effective_len(c) < min_chars]
        if not short:
            break
        i = min(short, key=lambda k: _effective_len(chunks[k]))
        sides = []                                   # (ưu_tiên, side)
        if i < len(chunks) - 1:
            sides.append(((gaps[i] != "para", -len(chunks[i + 1])), "R"))
        if i > 0:
            sides.append(((gaps[i - 1] != "para", -len(chunks[i - 1])), "L"))
        side = max(sides, key=lambda t: t[0])[1]     # hoà -> "R" (đứng trước)
        if side == "R":
            chunks[i] = chunks[i] + " " + chunks.pop(i + 1)
            gaps.pop(i)
        else:
            chunks[i - 1] = chunks[i - 1] + " " + chunks.pop(i)
            gaps.pop(i - 1)
    return chunks, gaps


@functools.cache
def _pipeline() -> SEAPipeline:
    return SEAPipeline(lang="vi")


def split(text: str) -> tuple[list[str], list[str]]:
    """Các đoạn để đọc và loại ranh giới giữa chúng: "para", "sentence" hoặc "minor".

    Tách câu TRƯỚC khi chuẩn hóa, vì chuẩn hóa xóa dấu ngoặc và làm dấu "?" trong câu trích dẫn bị nhầm là hết câu.
    Dấu câu cuối chỉ được chốt một lần cho mỗi đoạn, để "Thế à?" ở giữa đoạn không mất giọng hỏi.
    """
    normalizer = _pipeline().normalizer
    has_cues = "[" in text or "<|emotion_" in text
    chunks: list[str] = []
    gaps: list[str] = []
    for paragraph in RE_NEWLINE_SPLIT.split(text):
        sentences = split_into_sentences(paragraph)
        if not sentences:
            continue
        if has_cues:
            sentences = [_normalize_sentence_keep_cues(s, normalizer) for s in sentences]
        else:
            sentences = normalizer.normalize_batch(sentences, punc_norm=False)
        for i, chunk in enumerate(pack_sentences_into_chunks(sentences, MAX_CHARS)):
            if chunks:
                gaps.append("sentence" if i else "para")
            chunks.append(chunk)
    chunks = [punc_norm(c) for c in chunks]
    gaps = [g if g == "para" else _classify_gap(chunks[i]) for i, g in enumerate(gaps)]
    return _merge_short_chunks(chunks, gaps, MIN_CHARS)


def phonemes(text: str) -> str:
    """Ký hiệu âm của một đoạn. [cười], [thở dài], [hắng giọng] thành ký hiệu riêng của mô hình."""
    pipeline = _pipeline()
    if "[" not in text and "<|emotion_" not in text:
        return pipeline.run(text, punc_norm=True)
    out = ""
    for i, part in enumerate(_EMOTION_SPLIT_RE.split(text)):
        token = _emotion_tag_token(part) if i % 2 == 1 else None
        piece = token or (pipeline.run(part, punc_norm=False) if part.strip() else "")
        if not piece:
            continue
        attached = token is None and piece[0] in _ATTACHING_PUNCT
        out += piece if attached or not out else " " + piece
    return punc_norm(out)
