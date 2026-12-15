import re
import pytest
from app import app
from pathlib import Path


@pytest.fixture
def client():
    return app.test_client()


def body(client, mode):
    return client.get(f"/lab/dom/target?mode={mode}").get_data(as_text=True)


def test_vulnerable_page_ships_only_the_unsafe_sink(client):
    html = body(client, "vulnerable")
    assert "output.innerHTML = input" in html
    assert "textContent = input" not in html


def test_secure_page_never_contains_innerhtml(client):
    html = body(client, "secure")
    assert "output.textContent = input" in html
    assert "innerHTML" not in html


def test_both_modes_read_location_hash_and_react_to_changes(client):
    for mode in ("vulnerable", "secure"):
        html = body(client, mode)
        assert "window.location.hash" in html
        assert 'addEventListener("hashchange"' in html


def test_invalid_mode_falls_back_to_secure(client):
    html = body(client, "bogus")
    assert "output.textContent = input" in html
    assert "innerHTML" not in html


@pytest.mark.parametrize("mode", ["vulnerable", "secure"])
def test_dom_target_csp_blocks_exfiltration_and_sandboxes(client, mode):
    csp = client.get(f"/lab/dom/target?mode={mode}").headers["Content-Security-Policy"]
    for directive in ("sandbox allow-scripts allow-modals", "connect-src 'none'",
                      "form-action 'none'", "base-uri 'none'", "frame-ancestors 'self'",
                      "default-src 'none'"):
        assert directive in csp
    assert "allow-same-origin" not in csp


def test_dom_lab_iframe_is_sandboxed_without_same_origin(client):
    html = client.get("/labs/dom").get_data(as_text=True)
    tag = re.search(r"<iframe[^>]*data-lab-frame[^>]*>", html, re.S).group(0)
    sandbox = re.search(r'sandbox="([^"]*)"', tag).group(1)
    assert "allow-scripts" in sandbox
    assert "allow-same-origin" not in sandbox
    assert "allow-top-navigation" not in sandbox


def test_dom_lab_page_points_to_dom_target(client):
    html = client.get("/labs/dom").get_data(as_text=True)
    assert 'data-target-url="/lab/dom/target"' in html
    assert 'data-lab-type="dom"' in html

def test_sample_payload_quotes_the_onerror_attribute():
    js = (Path(__file__).resolve().parent.parent / "static" / "js" / "app.js").read_text(encoding="utf-8")
    line = next(l for l in js.splitlines() if "harmlessDemo =" in l)
    assert 'onerror="' in line