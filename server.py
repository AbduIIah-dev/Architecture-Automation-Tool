"""Local Cedar Studio static server and optional floor interpreter."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from research import research
import errno
import signal
import subprocess
import json
import os
from urllib.request import Request, urlopen

import providers
from interpreter import config, interpret, form_request

class Cedar(SimpleHTTPRequestHandler):
    def log_request(self, code="-", size="-"):
        # Never include query strings, request bodies, or credentials in logs.
        self.log_message("%s %s", self.command, code)

    def translate_path(self,path):
        route=path.split("?",1)[0]
        if route.startswith(("/layout-review/","/floor-review/","/opd-review/")):
            folder="opd-review" if route.startswith("/opd-review/") else "floor-review" if route.startswith("/floor-review/") else "layout-concepts"
            name=route.split("/",2)[2] or "index.html"
            if Path(name).name==name and Path(name).suffix in {".html",".json",".png",".webm",".pdf"}:
                return str(Path(__file__).resolve().parent/"checks"/folder/name)
        return super().translate_path(path)

    def reply(self, code, body):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        if self.path == "/api/brief/status":
            provider=config()
            return self.reply(200, {"available":bool(provider),"provider":provider[0] if provider else None})
        super().do_GET()

    def do_POST(self):
        if self.path not in ("/api/models","/api/brief","/api/research","/api/form"):
            return self.reply(404, {})
        if self.headers.get("Origin") not in ("http://127.0.0.1:8001", "http://localhost:8001") or self.headers.get_content_type() != "application/json":
            return self.reply(403, {})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= (1100000 if self.path == "/api/models" else 30000):
                return self.reply(413, {})
            body=json.loads(self.rfile.read(size))
            if not isinstance(body,dict):return self.reply(400,{})
            if self.path == "/api/models":
                if self.headers.get("Host") not in ("localhost:8001","127.0.0.1:8001"):
                    return self.reply(403, {})
                try:
                    return self.reply(200, providers.handle(body))
                except providers.ProviderError as exc:
                    return self.reply(422, {"error":str(exc),"code":exc.code,"diagnostic":exc.diagnostic})
                except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError):
                    return self.reply(400, {"error":"Invalid profile or provider response"})
            if self.path=="/api/research":
                uses=body.get("uses")
                if not isinstance(uses,list) or len(uses)>12 or not all(isinstance(u,str) and len(u)<=150 for u in uses):
                    return self.reply(400,{})
                description=body.get("activities","")
                if not isinstance(description,str) or len(description)>5600:
                    return self.reply(400,{})
                return self.reply(200,{"sources":research(uses,str(body.get("region","unspecified"))[:80],description)})
            provider=config()
            if not provider:
                return self.reply(503, {"available": False})
            if self.path=="/api/form":
                if body.get("task") not in {"extract","suggest","check"}:return self.reply(400,{})
                if body["task"]=="extract" and not isinstance(body.get("text"),str):return self.reply(400,{})
                try:return self.reply(200,form_request(*provider,body))
                except (OSError,ValueError,KeyError,TypeError,IndexError):return self.reply(502,{"status":"Provider error"})
            text = body["text"]
            if not isinstance(text, str) or not 0 < len(text.strip()) <= 5000:
                return self.reply(400, {})
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {})
        try:
            return self.reply(200,interpret(*provider,json.dumps(body,sort_keys=True,ensure_ascii=False)))
        except Exception:
            return self.reply(502, {"error": "AI interpretation unavailable"})

def load_provider_settings(path):
    """Read the private KEY=value file without running it as shell code."""
    if not path.exists():
        return
    for number, line in enumerate(path.read_text().splitlines(), 1):
        line = line.strip()
        if not line or line.startswith(("#", ";")):
            continue
        name, separator, value = line.partition("=")
        name = name.strip()
        if not separator or not name.isidentifier():
            raise ValueError(f"Invalid provider setting on line {number}")
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        os.environ[name] = value


def main():
    root = Path(__file__).resolve().parent
    handler = partial(Cedar, directory=str(root / "dist"))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 8001), handler)
    except OSError as exc:
        if exc.errno == errno.EADDRINUSE:
            raise SystemExit("Cedar Studio: port already in use (127.0.0.1:8001).")
        raise
    with server:
        # Build before loading private settings so frontend tools never inherit the file.
        if not all((root / "dist" / page).is_file() for page in ("index.html", "demo.html")):
            subprocess.run(["npm", "run", "build"], cwd=root, check=True)
        try:
            load_provider_settings(Path.home() / ".config/cedar-studio/provider.env")
        except (OSError, ValueError) as exc:
            raise SystemExit("Cedar Studio: could not read provider.env. Check permissions and KEY=value format.") from None
        print("Cedar Studio: http://127.0.0.1:8001/   Templates: http://127.0.0.1:8001/demo.html", flush=True)
        print("Press Ctrl+C to stop.", flush=True)
        server.serve_forever()


def interrupt(signum, frame):
    # Both the terminal process group and npm may deliver the same Ctrl+C.
    signal.signal(signal.SIGINT, signal.SIG_IGN)
    raise KeyboardInterrupt


if __name__ == "__main__":
    signal.signal(signal.SIGINT, interrupt)
    try:
        main()
    except KeyboardInterrupt:
        print("\nCedar Studio stopped.")
