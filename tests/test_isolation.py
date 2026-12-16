import re
from pathlib import Path

import pytest

from app import app

ROOT = Path(__file__).resolve().parent.parent

TARGETS = [
    "/lab/reflected/target?mode=vulnerable&q=x",
    "/lab/reflected/target?mode=secure&q=x",
    "/lab/dom/target?mode=vulnerable",
    "/lab/dom/target?mode=secure",
]
LAB_PAGES = ["/labs/reflected", "/labs/dom"]


@pytest.fixture
def client():
    return app.test_client()


@pytest.mark.parametrize("path", TARGETS)
def test_target_is_sandboxed_and_cannot_talk_to_network(client, path):
    r = client.get(path)
    csp = r.headers["Content-Security-Policy"]
    assert "sandbox allow-scripts allow-modals" in csp
    assert "allow-same-origin" not in csp
    assert "allow-top-navigation" not in csp
    for directive in ("default-src 'none'", "connect-src 'none'", "form-action 'none'",
                      "base-uri 'none'", "frame-ancestors 'self'"):
        assert directive in csp
    assert r.headers["Cache-Control"] == "no-store"
    assert r.headers["X-Content-Type-Options"] == "nosniff"


@pytest.mark.parametrize("path", TARGETS)
def test_target_pages_load_no_external_resources(client, path):
    html = client.get(path).get_data(as_text=True)
    assert not re.search(r"""(src|href)\s*=\s*["']?(https?:)?//""", html)


@pytest.mark.parametrize("path", LAB_PAGES)
def test_lab_host_iframe_has_no_same_origin_or_navigation(client, path):
    html = client.get(path).get_data(as_text=True)
    tag = re.search(r"<iframe[^>]*data-lab-frame[^>]*>", html, re.S).group(0)
    sandbox = re.search(r'sandbox="([^"]*)"', tag).group(1).split()
    assert sandbox == ["allow-scripts", "allow-modals"]


@pytest.mark.parametrize("path", LAB_PAGES + ["/", "/learn", "/labs", "/mitigation"])
def test_main_pages_do_not_allow_inline_script(client, path):
    csp = client.get(path).headers["Content-Security-Policy"]
    script_src = re.search(r"script-src ([^;]*)", csp).group(1)
    assert "'unsafe-inline'" not in script_src
    assert "frame-ancestors 'self'" in csp


def test_compose_binds_localhost_and_drops_privileges():
    text = (ROOT / "compose.yaml").read_text(encoding="utf-8")
    assert '"127.0.0.1:5000:5000"' in text
    assert "read_only: true" in text
    assert "cap_drop" in text and "ALL" in text
    assert "no-new-privileges:true" in text


def test_dockerfile_runs_as_non_root():
    text = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    assert re.search(r"^USER\s+(?!root)\S+", text, re.M)

def test_compose_network_is_not_internal():
    # jaringan internal membuat port publish tidak bisa diakses dari host
    text = (ROOT / "compose.yaml").read_text(encoding="utf-8")
    assert "internal: true" not in text