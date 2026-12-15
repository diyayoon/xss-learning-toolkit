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
