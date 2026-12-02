#!/usr/bin/env python3
"""本地预览：静态服务 dist，并把 /flags/ 与 /os-icons/ 透传到真实 Worker。"""
import http.server, socketserver, urllib.request, os, sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else 'dist'
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8788
UPSTREAM = sys.argv[3] if len(sys.argv) > 3 else 'https://monitor.a18016.ccwu.cc'
PROXY_PREFIX = ('/flags/', '/os-icons/', '/files/')


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store, must-revalidate')
        super().end_headers()

    def do_GET(self):
        if self.path.startswith(PROXY_PREFIX):
            url = UPSTREAM.rstrip('/') + self.path
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/126.0 Mobile Safari/537.36'})
                with urllib.request.urlopen(req, timeout=15) as r:
                    data = r.read()
                    self.send_response(200)
                    self.send_header('Content-Type', r.headers.get('Content-Type', 'application/octet-stream'))
                    self.send_header('Content-Length', str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)
            except Exception as e:
                self.send_error(502, str(e))
            return
        super().do_GET()

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('0.0.0.0', PORT), Handler) as httpd:
    print(f'preview on :{PORT} root={ROOT} upstream={UPSTREAM}', flush=True)
    httpd.serve_forever()
