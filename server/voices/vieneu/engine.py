"""Chạy mô hình giọng VieNeu-TTS v3 Turbo bằng ONNX trên CPU.

Trích từ VieNeu-TTS 3.9.1, Copyright 2025-2026 Pham Nguyen Ngoc Bao, Apache License 2.0 (xem LICENSE, NOTICE).
TransNow đã sửa: chỉ giữ phần chạy ONNX trên CPU với giọng có sẵn, bỏ nhân bản giọng, lọc ồn, GPU và phát dần.

Mỗi khung âm thanh dài 80 ms gồm n_vq mã. Mô hình chính đoán khung tiếp theo, mô hình "acoustic" đoán lần lượt
từng mã trong khung, và bộ giải mã MOSS biến các mã thành âm thanh 48 kHz.
"""
import json
from collections import Counter, deque
from pathlib import Path

import numpy as np
import onnxruntime
from tokenizers import Tokenizer

from ...config import VOICE_DIR
from . import RATE, guard, text as reading

TEMPERATURE, TOP_K, TOP_P = 0.8, 25, 0.95
REPEAT_PENALTY, REPEAT_WINDOW = 1.2, 64  # chỉ phạt mã vừa lặp gần đây, không thì giọng trôi dần ở câu dài
MAX_FRAMES = 300
DECODE_WINDOW = 25
PAD_CODE = 455  # khung thừa ở đuôi giọng mẫu, nghe thành một tiếng lạ


class _Recent:
    """Các mã xuất hiện trong REPEAT_WINDOW khung gần nhất."""

    def __init__(self) -> None:
        self.codes: Counter = Counter()
        self._order: deque = deque()

    def add(self, code: int) -> None:
        self.codes[code] += 1
        self._order.append(code)
        if len(self._order) > REPEAT_WINDOW:
            old = self._order.popleft()
            self.codes[old] -= 1
            if not self.codes[old]:
                del self.codes[old]


def _pick(logits: np.ndarray, recent: _Recent) -> int:
    logits = logits.astype(np.float32)
    if recent.codes:
        seen = np.fromiter(recent.codes, dtype=np.int64, count=len(recent.codes))
        value = logits[seen]
        logits[seen] = np.where(value < 0, value * REPEAT_PENALTY, value / REPEAT_PENALTY)
    logits = logits / TEMPERATURE
    best = np.argpartition(logits, -TOP_K)[-TOP_K:]
    order = np.argsort(logits[best])[::-1]
    best = best[order]
    p = np.exp(logits[best] - np.max(logits[best]))
    p = p / np.sum(p)
    p = p * ((np.cumsum(p) - p) < TOP_P)
    return int(best[np.random.choice(len(best), p=p / p.sum())])


def _load_voices() -> tuple[list[dict], dict[str, tuple[np.ndarray, np.ndarray]]]:
    presets = json.loads((Path(__file__).parent / "voices.json").read_text(encoding="utf-8"))["presets"]
    listed, data = [], {}
    # Giọng được tác giả chọn thì đứng đầu.
    for name, v in sorted(presets.items(), key=lambda item: item[1].get("featured") or len(presets)):
        label = f"{name} — {v['description']}" if v.get("description") else name
        listed.append({"id": name, "label": f"⭐ {label}" if v.get("featured") else label})
        codes = np.asarray(v["codes"], dtype=np.int64)
        if codes[-1, 0] == PAD_CODE:
            codes = codes[:-1]
        data[name] = (np.asarray(v["speaker_emb"], dtype=np.float32), codes)
    return listed, data


class VieNeu:
    def __init__(self, threads: int, folder: Path = VOICE_DIR) -> None:
        config = json.loads((folder / "config.json").read_text(encoding="utf-8"))
        self._channels = int(config["n_vq"])
        self._hidden = int(config["hidden_size"])
        self._pad = int(config["audio_pad_token_id"])
        self._text_start = int(config["text_prompt_start_token_id"])
        self._text_end = int(config["text_prompt_end_token_id"])
        self._speech = int(config["speech_generation_start_token_id"])
        self._speech_end = int(config["speech_generation_end_token_id"])
        self._ref_slot = int(config["audio_ref_slot_token_id"])
        self._style = int(config["default_style_token_id"])
        heads = int(config["local_num_attention_heads"])
        empty = np.zeros((1, heads, 0, self._hidden // heads), dtype=np.float32)
        self._layers = int(config["num_hidden_layers"])
        self._acoustic_empty = [empty] * (2 * int(config["local_num_hidden_layers"]))

        with np.load(folder / "vieneu_v3_heads.npz") as weights:
            self._text_emb = weights["text_emb"].astype(np.float32)
            self._audio_emb = weights["audio_emb"].astype(np.float32)
            self._voice_w, self._voice_b, self._norm_w, self._norm_b = (
                weights[name].astype(np.float32) for name in ("xvec_w", "xvec_b", "xvec_ln_w", "xvec_ln_b")
            )
            self._norm_eps = float(weights["xvec_ln_eps"])
        self._tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))

        options = onnxruntime.SessionOptions()
        options.inter_op_num_threads = 1
        options.intra_op_num_threads = threads
        options.add_session_config_entry("session.intra_op.allow_spinning", "0")  # không quay vòng chờ, đỡ tốn CPU

        def session(name: str) -> onnxruntime.InferenceSession:
            return onnxruntime.InferenceSession(str(folder / name), options, providers=["CPUExecutionProvider"])

        self._prefill = session("vieneu_prefill.onnx")
        self._step = session("vieneu_decode_step.onnx")
        self._acoustic = session("vieneu_acoustic_cached.onnx")
        self._decoder = session("moss_audio_tokenizer_decode_step.onnx")
        self._decoder_outputs = [o.name for o in self._decoder.get_outputs()]
        meta = json.loads((folder / "codec_browser_onnx_meta.json").read_text(encoding="utf-8"))
        self._decoder_state = meta["streaming_decode"]
        self._listed, self._voices = _load_voices()

    def voices(self) -> list[dict]:
        return self._listed

    def speak(self, text: str, voice: str) -> np.ndarray:
        """Âm thanh 48 kHz, một kênh, từ -1 đến 1."""
        if voice not in self._voices:
            raise ValueError(f"Không có giọng {voice}")
        chunks, gaps = reading.split(text)
        if not chunks:
            return np.zeros(0, dtype=np.float32)
        return guard.join([self._speak_chunk(reading.phonemes(c), voice) for c in chunks], gaps, RATE)

    def _speak_chunk(self, phonemes: str, voice: str) -> np.ndarray:
        limit = min(MAX_FRAMES, guard.max_frames(phonemes))
        embedding, codes = self._voices[voice]
        anchor = self._anchor(embedding)
        prompt = self._embed(self._prompt(phonemes, codes), anchor)

        def attempt() -> tuple[np.ndarray, tuple]:
            frames = self._generate(prompt, anchor, limit)
            wav = self._decode(frames)
            return wav, guard.check(wav, RATE, phonemes, limit, len(frames))

        wav, verdict = attempt()
        for _ in range(guard.MAX_RETRIES):
            if not verdict[0]:
                break
            again, second = attempt()
            if guard.is_better(second, verdict):
                wav, verdict = again, second
        return wav

    def _anchor(self, embedding: np.ndarray) -> np.ndarray:
        v = embedding @ self._voice_w.T + self._voice_b
        v = (v - v.mean()) / np.sqrt(v.var() + self._norm_eps)
        return (v * self._norm_w + self._norm_b).astype(np.float32)

    def _prompt(self, phonemes: str, codes: np.ndarray) -> np.ndarray:
        """Mỗi hàng: một mã chữ, rồi n_vq mã âm thanh. Chữ cần đọc đứng trước, giọng mẫu theo sau."""
        ids = self._tokenizer.encode(phonemes, add_special_tokens=False).ids
        ids = [self._style, self._text_start, *ids, self._text_end]
        rows = np.full((len(ids) + len(codes), self._channels + 1), self._pad, dtype=np.int64)
        rows[: len(ids), 0] = ids
        rows[len(ids) :, 0] = self._ref_slot
        rows[len(ids) :, 1:] = codes
        return rows

    def _embed(self, rows: np.ndarray, anchor: np.ndarray) -> np.ndarray:
        out = self._text_emb[rows[:, 0]]
        for channel in range(self._channels):
            ids = rows[:, channel + 1]
            real = ids != self._pad
            out = out + self._audio_emb[channel][np.where(real, ids, 0)] * real[:, None]
        return (out + anchor[None])[None].astype(np.float32)

    def _generate(self, prompt: np.ndarray, anchor: np.ndarray, limit: int) -> np.ndarray:
        hidden, *past = self._prefill.run(None, {"inputs_embeds": prompt})
        recent = [_Recent() for _ in range(self._channels)]
        row = np.full((1, self._channels + 1), self._speech, dtype=np.int64)
        frames = []
        for i in range(limit):
            codes, finished = self._frame(hidden[0, -1], recent)
            frames.append(codes)
            if finished:
                break
            row[0, 1:] = codes
            feed = {"inputs_embeds": self._embed(row, anchor), "position_ids": np.array([[prompt.shape[1] + i]], np.int64)}
            hidden, *past = self._step.run(None, feed | _past(past, self._layers))
        return np.asarray(frames, dtype=np.int64)

    def _frame(self, hidden: np.ndarray, recent: list[_Recent]) -> tuple[list[int], bool]:
        """n_vq mã của một khung, và khung này có phải khung cuối không."""
        layers = len(self._acoustic_empty) // 2
        tokens = np.stack([hidden, self._text_emb[self._speech]])[None].astype(np.float32)
        out, *past = self._acoustic.run(
            None, {"token_emb": tokens, "position_ids": np.array([[0, 1]], np.int64)} | _past(self._acoustic_empty, layers)
        )
        finished = int((out[0, 0] @ self._text_emb.T).argmax()) == self._speech_end
        codes: list[int] = []
        for channel in range(self._channels):
            if channel:
                token = self._audio_emb[channel - 1][codes[-1]].reshape(1, 1, self._hidden)
                feed = {"token_emb": token, "position_ids": np.array([[channel + 1]], np.int64)}
                out, *past = self._acoustic.run(None, feed | _past(past, layers))
            code = _pick(out[0, -1] @ self._audio_emb[channel].T, recent[channel])
            recent[channel].add(code)
            codes.append(code)
        return codes, finished

    def _decode(self, frames: np.ndarray) -> np.ndarray:
        """Giải mã từng cửa sổ ngắn: giống hệt giải mã một lần, mà không ngốn RAM theo độ dài câu."""
        offsets, caches = self._decoder_state["transformer_offsets"], self._decoder_state["attention_caches"]
        state = {t["input_name"]: np.zeros(t["shape"], np.int32) for t in offsets}
        renamed = {t["output_name"]: t["input_name"] for t in offsets}
        for c in caches:
            state[c["offset_input_name"]] = np.zeros(c["offset_shape"], np.int32)
            state[c["cached_keys_input_name"]] = np.zeros(c["cache_shape"], np.float32)
            state[c["cached_values_input_name"]] = np.zeros(c["cache_shape"], np.float32)
            state[c["cached_positions_input_name"]] = np.full(c["positions_shape"], -1, np.int32)
            for part in ("offset", "cached_keys", "cached_values", "cached_positions"):
                renamed[c[f"{part}_output_name"]] = c[f"{part}_input_name"]
        wavs = []
        for start in range(0, len(frames), DECODE_WINDOW):
            codes = frames[start : start + DECODE_WINDOW].astype(np.int32)[None]
            feed = {"audio_codes": codes, "audio_code_lengths": np.array([codes.shape[1]], np.int32)}
            out = dict(zip(self._decoder_outputs, self._decoder.run(None, feed | state)))
            state = {name: out[source] for source, name in renamed.items()}
            wavs.append(out["audio"][0].mean(0)[: int(out["audio_lengths"][0])].astype(np.float32))
        return np.concatenate(wavs)


def _past(past: list[np.ndarray], layers: int) -> dict[str, np.ndarray]:
    """Mô hình trả về mọi khóa trước rồi tới mọi giá trị."""
    return {f"past_k_{i}": past[i] for i in range(layers)} | {f"past_v_{i}": past[layers + i] for i in range(layers)}
