import json
from typing import Annotated, Literal

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from .config import MANIFEST
from .listen.service import MAX_BYTES
from .listen.service import MISSING as NO_LISTENER
from .listen.service import ListenerUnavailable
from .security import OnlyOwnExtension
from .translate.runtime import MISSING, TranslatorUnavailable
from .voices.manager import VoiceUnavailable

MAX_TEXT = 600
Text = Annotated[str, Field(min_length=1, max_length=MAX_TEXT)]
Name = Annotated[str, Field(min_length=1, max_length=200)]


class StatusRequest(BaseModel):
    version: Annotated[str, Field(max_length=20)] | None = None


class OpenedRequest(BaseModel):
    event: Literal["video", "panel"]
    need: Literal["none", "translate", "listen"]


class SpeakRequest(BaseModel):
    text: str
    voice: str | None = None


class Sentence(BaseModel):
    id: int
    text: Text
    ms: Annotated[int, Field(gt=0)]


class Term(BaseModel):
    source: Annotated[str, Field(alias="from", min_length=1, max_length=60)]
    to: Annotated[str, Field(max_length=60)] = ""


class TranslateRequest(BaseModel):
    site: Name
    video: Name
    track: Name
    kind: Literal["manual", "auto"]
    style: Literal["course", "casual"]
    lang: Literal["en", "ko", "zh", "ja"] = "en"
    before: Annotated[list[Text], Field(max_length=5)] = []
    sentences: Annotated[list[Sentence], Field(min_length=1, max_length=20)]
    terms: Annotated[list[Term], Field(max_length=200)] = []

    @field_validator("sentences")
    @classmethod
    def ids_are_unique(cls, sentences):
        if len({s.id for s in sentences}) != len(sentences):
            raise ValueError("id bị trùng")
        return sentences


def extension_version() -> str | None:
    try:
        return json.loads(MANIFEST.read_text(encoding="utf-8"))["version"]
    except (OSError, ValueError, KeyError):
        return None


def create_app(voices, translator=None, listener=None, on_show=None, on_opened=None) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(OnlyOwnExtension)
    app.state.extension_seen = None  # phiên bản tiện ích đã hỏi; rỗng khi là bản cũ
    extension = extension_version()  # đọc một lần: sửa mã khi đang chạy thì chưa ảnh hưởng tiện ích

    @app.exception_handler(RequestValidationError)
    def bad_request(request: Request, error: RequestValidationError):
        return JSONResponse({"detail": "Yêu cầu không đúng dạng."}, 400)

    @app.post("/status")
    def status(request: StatusRequest | None = None):
        if request:
            app.state.extension_seen = request.version or ""
        state = translator.state() if translator else {"state": "missing", "message": MISSING}
        hearing = listener.state() if listener else {"state": "missing", "message": NO_LISTENER}
        return {**voices.status(), "translator": state, "listener": hearing, "extension": extension}

    @app.post("/show")
    def show():
        """Bấm biểu tượng khi TransNow đã chạy: hiện cửa sổ đang có."""
        if on_show is None:
            raise HTTPException(404)
        on_show()
        return {"ok": True}

    @app.post("/opened")
    def opened(request: OpenedRequest):
        """Người xem vừa mở video hoặc bảng TransNow: có thể sắp cần dịch hay nghe."""
        if on_opened:
            on_opened(request.event, request.need)
        return {"ok": True}

    @app.post("/translate")
    def translate(request: TranslateRequest):
        if translator is None:
            raise HTTPException(503, MISSING)
        try:
            return translator.translate(**request.model_dump(by_alias=True))
        except TranslatorUnavailable as error:
            raise HTTPException(503, str(error)) from error

    @app.post("/listen")
    async def listen(request: Request):
        """Thân là PCM 16-bit, 16 kHz, một kênh, tối đa 30 giây."""
        pcm = await request.body()
        if not pcm or len(pcm) % 2 or len(pcm) > MAX_BYTES:
            raise HTTPException(400, "Đoạn tiếng trống, hỏng hoặc quá dài.")
        if listener is None:
            raise HTTPException(503, NO_LISTENER)
        try:
            await run_in_threadpool(listener.prepare)  # trước, vì nạp mô hình dịch chiếm hết ổ đĩa
            if translator:
                await run_in_threadpool(translator.warm)
            return await run_in_threadpool(listener.hear, pcm)
        except ListenerUnavailable as error:
            raise HTTPException(503, str(error)) from error

    @app.post("/speak")
    def speak(request: SpeakRequest):
        text = request.text.strip()
        if not text or len(text) > MAX_TEXT:
            raise HTTPException(400, "Câu trống hoặc quá dài.")
        try:
            audio, engine = voices.speak(text, request.voice)
        except VoiceUnavailable as error:
            raise HTTPException(503, str(error)) from error
        return Response(audio, media_type="audio/wav", headers={"X-TN-Engine": engine})

    return app
