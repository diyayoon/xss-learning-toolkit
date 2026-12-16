from app import app


def test_home_page_loads():
    client = app.test_client()
    response = client.get("/")
    assert response.status_code == 200
    assert b"XSS Learning Toolkit" in response.data
    assert response.headers.get("X-Content-Type-Options") == "nosniff"


def test_learning_and_navigation_pages_load():
    client = app.test_client()
    for path in ("/learn", "/labs", "/mitigation", "/labs/reflected", "/labs/dom"):
        response = client.get(path)
        assert response.status_code == 200, path


def test_reflected_secure_mode_escapes_markup():
    client = app.test_client()
    response = client.get("/lab/reflected/target?mode=secure&q=%3Cstrong%3Ehello%3C%2Fstrong%3E")
    assert response.status_code == 200
    assert b"&lt;strong&gt;hello&lt;/strong&gt;" in response.data
    assert b"<strong>hello</strong>" not in response.data


def test_reflected_vulnerable_mode_reflects_markup_only_in_lab():
    client = app.test_client()
    response = client.get("/lab/reflected/target?mode=vulnerable&q=%3Cstrong%3Ehello%3C%2Fstrong%3E")
    assert response.status_code == 200
    assert b"<strong>hello</strong>" in response.data
    csp = response.headers.get("Content-Security-Policy", "")
    assert "sandbox allow-scripts allow-modals" in csp
    assert "connect-src 'none'" in csp


def test_dom_lab_has_mode_specific_sink():
    client = app.test_client()
    vulnerable = client.get("/lab/dom/target?mode=vulnerable")
    secure = client.get("/lab/dom/target?mode=secure")
    assert vulnerable.status_code == 200
    assert secure.status_code == 200
    assert b"output.innerHTML = input" in vulnerable.data
    assert b"output.textContent = input" in secure.data


def test_invalid_mode_defaults_to_secure():
    client = app.test_client()
    response = client.get("/lab/reflected/target?mode=unknown&q=test")
    assert b"SECURE IMPLEMENTATION" in response.data
    assert b"VULNERABLE IMPLEMENTATION" not in response.data


def test_lab_interface_uses_sandbox_without_same_origin():
    client = app.test_client()
    response = client.get("/labs/reflected")
    assert response.status_code == 200
    assert b'sandbox="allow-scripts allow-modals"' in response.data
    assert b"allow-same-origin" not in response.data


# ---------------------------------------------------------------------------
# Reflected XSS: behaviour tests (Workstream B)
# ---------------------------------------------------------------------------

DEMO_PAYLOAD = '<img src=x onerror="window.reportLabExecution(event)">'


def _reflected(client, mode, payload):
    return client.get(
        "/lab/reflected/target",
        query_string={"mode": mode, "q": payload},
    )


def test_reflected_same_input_differs_by_mode():
    client = app.test_client()
    vulnerable = _reflected(client, "vulnerable", DEMO_PAYLOAD)
    secure = _reflected(client, "secure", DEMO_PAYLOAD)

    # Vulnerable: markup reaches the HTML response unchanged.
    assert DEMO_PAYLOAD.encode() in vulnerable.data

    # Secure: the same input is HTML-escaped, no raw tag or raw handler.
    assert DEMO_PAYLOAD.encode() not in secure.data
    assert b"<img" not in secure.data
    assert (
        b"&lt;img src=x onerror=&#34;window.reportLabExecution(event)&#34;&gt;"
        in secure.data
    )


def test_reflected_script_context_is_json_escaped_in_both_modes():
    client = app.test_client()
    payload = "</script><script>alert(1)</script>"
    escaped = b"\\u003c/script\\u003e\\u003cscript\\u003ealert(1)\\u003c/script\\u003e"

    for mode in ("vulnerable", "secure"):
        response = _reflected(client, mode, payload)
        assert escaped in response.data, mode

    # Secure mode must not reflect a raw script element anywhere.
    secure = _reflected(client, "secure", payload)
    assert b"<script>alert(1)</script>" not in secure.data


def test_reflected_input_is_truncated_to_500_chars():
    client = app.test_client()
    for mode in ("vulnerable", "secure"):
        response = _reflected(client, mode, "A" * 600)
        assert b"A" * 500 in response.data, mode
        assert b"A" * 501 not in response.data, mode


def test_reflected_isolation_headers_apply_to_both_modes():
    client = app.test_client()
    for mode in ("vulnerable", "secure"):
        response = _reflected(client, mode, "test")
        csp = response.headers.get("Content-Security-Policy", "")
        assert "sandbox allow-scripts allow-modals" in csp, mode
        assert "allow-same-origin" not in csp, mode
        assert "default-src 'none'" in csp, mode
        assert "connect-src 'none'" in csp, mode
        assert "form-action 'none'" in csp, mode
        assert response.headers.get("Cache-Control") == "no-store", mode
