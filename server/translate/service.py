import json
import time

from . import prompts
from . import terms as glossary
from .cache import TranslationCache
from .runtime import TranslatorUnavailable

ENGINE = "local"
TRIES = 2
TOTAL_SECONDS = 25  # Edge có thể tắt phần nền của tiện ích khi đợi quá 30 giây


def _key(text: str, wanted: dict[str, str] | None) -> str:
    """Câu không có từ nào thì khóa vẫn như trước, nên bản dịch đã lưu còn dùng được."""
    return text + "\n" + json.dumps(wanted, ensure_ascii=False, sort_keys=True) if wanted else text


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

    def translate(
        self, site: str, video: str, track: str, kind: str, style: str, before: list[str], sentences: list[dict],
        lang: str = "en", terms: list[dict] | None = None,
    ) -> dict:
        scope = (site, video, track, style, ENGINE, self._model, prompts.VERSION)
        wanted = {s["id"]: found for s in sentences if (found := glossary.used(s["text"], terms or []))}
        keys = {s["id"]: _key(s["text"], wanted.get(s["id"])) for s in sentences}
        saved = self._cache.get(scope, list(keys.values()))
        texts = {id: saved[key] for id, key in keys.items() if key in saved}
        left = [s for s in sentences if s["id"] not in texts]
        if left:
            self._runtime.ensure()
            self._require_ready()
        spare = {}  # bản dịch thiếu từ đã quy định, vẫn hơn là không có gì
        deadline = time.monotonic() + TOTAL_SECONDS
        for _ in range(TRIES):
            seconds = deadline - time.monotonic()
            if not left or seconds <= 0:
                break
            found = self._ask(kind, style, before, left, lang, seconds, {s["id"]: wanted[s["id"]] for s in left if s["id"] in wanted})
            good = {id: text for id, text in found.items() if not glossary.missing(text, wanted.get(id, {}))}
            self._cache.put(scope, {keys[id]: text for id, text in good.items()})
            texts |= good
            spare = found | spare
            left = [s for s in left if s["id"] not in good]
        rest = {s["id"]: spare[s["id"]] for s in left if s["id"] in spare}
        self._cache.put(scope, {keys[id]: text for id, text in rest.items()})
        texts |= rest
        left = [s for s in left if s["id"] not in rest]
        return {
            "translations": [{"id": s["id"], "text": texts[s["id"]]} for s in sentences if s["id"] in texts],
            "failed": [s["id"] for s in left],
        }

    def _require_ready(self) -> None:
        state = self._runtime.state()
        if state["state"] != "ready":
            raise TranslatorUnavailable(state["message"])

    def _ask(self, kind: str, style: str, before: list[str], sentences: list[dict], lang: str, seconds: float, terms: dict) -> dict[int, str]:
        messages, schema, max_tokens = prompts.build(kind, style, before, sentences, lang, terms)
        try:
            return prompts.read(self._runtime.chat(messages, schema, max_tokens, seconds=seconds, **self._options), sentences, terms)
        except TranslatorUnavailable:
            self._require_ready()  # mô hình còn sống thì chỉ là một lần trả lời hỏng
            return {}
