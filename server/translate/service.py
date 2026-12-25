import time

from . import prompts
from .cache import TranslationCache
from .runtime import TranslatorUnavailable

ENGINE = "local"
TRIES = 2
TOTAL_SECONDS = 25  # Edge có thể tắt phần nền của tiện ích khi đợi quá 30 giây


class Translator:
    """Bản đã lưu trước, rồi mới tới mô hình; câu thiếu được hỏi lại một lần."""

    def __init__(self, runtime, cache: TranslationCache, model: str, options: dict | None = None):
        self._runtime = runtime
        self._cache = cache
        self._model = model
        self._options = options or {}

    def state(self) -> dict:
        return self._runtime.state()

    def warm(self) -> None:
        """Nạp mô hình trước, khi biết chắc sắp có câu cần dịch."""
        self._runtime.ensure()

    def set_idle(self, seconds: float) -> None:
        self._runtime.set_idle(seconds)

    def free(self) -> None:
        self._runtime.stop()

    def translate(self, site: str, video: str, track: str, kind: str, style: str, before: list[str], sentences: list[dict], lang: str = "en") -> dict:
        scope = (site, video, track, style, ENGINE, self._model, prompts.VERSION)
        saved = self._cache.get(scope, [s["text"] for s in sentences])
        texts = {s["id"]: saved[s["text"]] for s in sentences if s["text"] in saved}
        left = [s for s in sentences if s["id"] not in texts]
        if left:
            self._runtime.ensure()
            self._require_ready()
        deadline = time.monotonic() + TOTAL_SECONDS
        for _ in range(TRIES):
            seconds = deadline - time.monotonic()
            if not left or seconds <= 0:
                break
            found = self._ask(kind, style, before, left, lang, seconds)
            self._cache.put(scope, {s["text"]: found[s["id"]] for s in left if s["id"] in found})
            texts |= found
            left = [s for s in left if s["id"] not in found]
        return {
            "translations": [{"id": s["id"], "text": texts[s["id"]]} for s in sentences if s["id"] in texts],
            "failed": [s["id"] for s in left],
        }

    def _require_ready(self) -> None:
        state = self._runtime.state()
        if state["state"] != "ready":
            raise TranslatorUnavailable(state["message"])

    def _ask(self, kind: str, style: str, before: list[str], sentences: list[dict], lang: str, seconds: float) -> dict[int, str]:
        messages, schema, max_tokens = prompts.build(kind, style, before, sentences, lang)
        try:
            return prompts.read(self._runtime.chat(messages, schema, max_tokens, seconds=seconds, **self._options), sentences)
        except TranslatorUnavailable:
            self._require_ready()  # mô hình còn sống thì chỉ là một lần trả lời hỏng
            return {}
