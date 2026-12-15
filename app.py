from __future__ import annotations

import os

from flask import Flask, make_response, render_template, request

app = Flask(__name__)
app.config.update(
    MAX_CONTENT_LENGTH=1 * 1024 * 1024,
)


def apply_common_headers(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cache-Control"] = "no-store"
    return response


def render_page(template: str, **context):
    response = make_response(render_template(template, **context))
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' https://cdn.tailwindcss.com; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; "
        "font-src 'self' data:; "
        "connect-src 'self'; "
        "frame-src 'self'; "
        "object-src 'none'; "
        "base-uri 'self'; "
        "form-action 'self'; "
        "frame-ancestors 'self'"
    )
    return apply_common_headers(response)


def render_isolated_lab(template: str, **context):
    """Return a deliberately isolated document used only inside a sandboxed iframe.

    The vulnerable mode is intentionally unsafe for local education. The response
    CSP and the parent iframe sandbox prevent access to the main app's origin,
    storage, cookies, network connections, and top-level navigation.
    """
    response = make_response(render_template(template, **context))
    response.headers["Content-Security-Policy"] = (
        "default-src 'none'; "
        "script-src 'unsafe-inline'; "
        "style-src 'unsafe-inline'; "
        "img-src data:; "
        "connect-src 'none'; "
        "form-action 'none'; "
        "base-uri 'none'; "
        "frame-ancestors 'self'; "
        "sandbox allow-scripts allow-modals"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def home():
    return render_page("index.html", page_title="Beranda", active_page="home")


@app.get("/learn")
def learn():
    return render_page("learn.html", page_title="Materi XSS", active_page="learn")


@app.get("/labs")
def labs():
    return render_page("labs.html", page_title="Lab Interaktif", active_page="labs")


@app.get("/labs/reflected")
def reflected_lab_page():
    return render_page(
        "lab_detail.html",
        page_title="Reflected XSS Lab",
        active_page="labs",
        lab_type="reflected",
        lab_name="Reflected XSS",
        lab_number="LAB 01",
        lab_summary=(
            "Reflected XSS terjadi ketika input yang dikendalikan pengguna dikembalikan melalui "
            "HTTP Response tanpa Output Encoding yang sesuai."
        ),
        source_label="HTTP Request query parameter (?q=)",
        sink_label="HTML Response context",
        target_url="/lab/reflected/target",
    )


@app.get("/labs/dom")
def dom_lab_page():
    return render_page(
        "lab_detail.html",
        page_title="DOM-based XSS Lab",
        active_page="labs",
        lab_type="dom",
        lab_name="DOM-based XSS",
        lab_number="LAB 02",
        lab_summary=(
            "DOM-based XSS terjadi ketika JavaScript sisi klien membaca data dari URL dan "
            "mengirimkannya ke DOM sink yang tidak aman."
        ),
        source_label="URL fragment (location.hash)",
        sink_label="DOM rendering sink",
        target_url="/lab/dom/target",
    )


@app.get("/mitigation")
def mitigation():
    return render_page("mitigation.html", page_title="Panduan Mitigasi", active_page="mitigation")


@app.get("/lab/reflected/target")
def reflected_target():
    mode = request.args.get("mode", "secure")
    if mode not in {"vulnerable", "secure"}:
        mode = "secure"
    query = request.args.get("q", "")[:500]
    return render_isolated_lab("labs/reflected_target.html", mode=mode, query=query)


@app.get("/lab/dom/target")
def dom_target():
    mode = request.args.get("mode", "secure")
    if mode not in {"vulnerable", "secure"}:
        mode = "secure"
    return render_isolated_lab("labs/dom_target.html", mode=mode)


@app.errorhandler(413)
def request_too_large(_error):
    return render_page("error.html", page_title="Permintaan terlalu besar", active_page="", code=413,
                       message="Permintaan yang dikirim melebihi batas ukuran yang diterima lab ini."), 413


@app.errorhandler(404)
def not_found(_error):
    return render_page("error.html", page_title="Halaman tidak ditemukan", active_page="", code=404,
                       message="Halaman yang Anda cari tidak ditemukan."), 404


if __name__ == "__main__":
    # Local-only binding by default. Do not expose the intentionally vulnerable
    # training lab to a public network.
    app.run(host=os.environ.get("APP_HOST", "127.0.0.1"), port=5000, debug=False)
