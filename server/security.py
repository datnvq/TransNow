"""Chỉ nhận yêu cầu từ đúng tiện ích TransNow.

Trang web bất kỳ cũng gửi được yêu cầu tới 127.0.0.1, nhưng trình duyệt không cho
trang đó giả Origin của tiện ích. Kiểm tra Host chặn thêm kiểu trỏ tên miền về máy này.
"""
from starlette.responses import JSONResponse

from .config import EXTENSION_ID, HOST, PORT

ALLOWED_ORIGIN = f"chrome-extension://{EXTENSION_ID}"
ALLOWED_HOST = f"{HOST}:{PORT}"


class OnlyOwnExtension:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            return await self.app(scope, receive, send)
        headers = dict(scope.get("headers", []))
        allowed = (
            scope["type"] == "http"
            and headers.get(b"origin", b"").decode("latin-1") == ALLOWED_ORIGIN
            and headers.get(b"host", b"").decode("latin-1") == ALLOWED_HOST
        )
        if not allowed:
            response = JSONResponse({"error": "forbidden"}, status_code=403)
            return await response(scope, receive, send)
        await self.app(scope, receive, send)
