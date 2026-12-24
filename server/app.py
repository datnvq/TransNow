from fastapi import FastAPI

from .security import OnlyOwnExtension


def create_app(voices) -> FastAPI:
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(OnlyOwnExtension)

    @app.post("/status")
    def status():
        return voices.status()

    return app
