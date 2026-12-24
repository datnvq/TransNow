"""Đóng vai llama-server: cùng cách nhận cổng, key và kiểm tra sức khỏe."""
import json
import os
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

mode, record = sys.argv[1], sys.argv[2]
with open(record, "a", encoding="utf-8") as f:
    f.write(json.dumps({"pid": os.getpid(), "args": sys.argv[3:], "key": os.environ.get("LLAMA_API_KEY")}) + "\n")
if mode == "die":
    sys.exit(1)
ready_at = time.monotonic() + (0.6 if mode != "hang" else 999)


class Handler(BaseHTTPRequestHandler):
    def reply(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200 if time.monotonic() >= ready_at else 503, {})

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.headers["Authorization"] != f"Bearer {os.environ['LLAMA_API_KEY']}":
            return self.reply(401, {})
        text = body["messages"][-1]["content"]
        if text == "crash":
            os._exit(3)
        if text == "slow":
            time.sleep(1.5)
        self.reply(200, {"choices": [{"message": {"content": f" {text}|{'response_format' in body}|{body['max_tokens']} "}}]})

    def log_message(self, *_):
        pass


port = int(sys.argv[sys.argv.index("--port") + 1])
ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
