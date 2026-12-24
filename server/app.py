from fastapi import FastAPI, HTTPException, Response
from pydantic import BaseModel

from .security import OnlyOwnExtension
from .voices.manager import VoiceUnavailable

MAX_TEXT = 600


class SpeakRequest(BaseModel):
    text: str
    voice: str | None = None


def create_app(voices) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(OnlyOwnExtension)

    @app.post("/status")
    def status():
        return voices.status()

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
