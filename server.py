"""
LuminaMap — Zero-Dependency Offline Local Server (Python 3)
Serves ES Modules with proper MIME types and opens LuminaMap in your browser.
"""

import http.server
import mimetypes
import os
import socketserver
import threading
import webbrowser

PORT = 8765
HOST = "127.0.0.1"

# Ensure ES modules & media formats always have exact MIME types on Windows 11
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("video/mp4", ".mp4")
mimetypes.add_type("video/webm", ".webm")


class StudioHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        # Prevent stale JS/CSS caching during local offline sessions
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def log_message(self, format, *args):
        pass  # Keep console clean


def find_server(start_port):
    for port in range(start_port, start_port + 20):
        try:
            socketserver.TCPServer.allow_reuse_address = True
            return socketserver.TCPServer((HOST, port), StudioHTTPRequestHandler), port
        except OSError:
            continue
    raise RuntimeError("Could not bind a local port for LuminaMap.")


def main():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    httpd, port = find_server(PORT)
    url = f"http://{HOST}:{port}/index.html"
    print("====================================================")
    print("  LuminaMap Architectural Projection Mapping Studio")
    print(f"  Running locally at: {url}")
    print("  Press Ctrl+C to stop the server.")
    print("====================================================")

    threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down LuminaMap server...")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
