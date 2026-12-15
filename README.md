# XSS Learning Toolkit

A lightweight, web-based learning and demonstration project for Cross-Site Scripting (XSS). It combines short learning material with two local interactive labs: Reflected XSS and DOM-based XSS. Each lab has a Vulnerable mode and a Secure mode.

> **Safety:** The vulnerable examples are intentionally unsafe and must only be used through this local training application. The target documents are served with a restrictive Content Security Policy and embedded in a sandboxed iframe without `allow-same-origin`. Do not deploy this project publicly or use it against third-party websites.

## Features

- Clean, responsive top navigation.
- Introductory XSS learning page covering reflected, stored, and DOM-based XSS.
- Reflected XSS lab using a real Flask query parameter and HTML response.
- DOM-based XSS lab using `location.hash` and a client-side DOM sink.
- Same-input Vulnerable / Secure mode comparison.
- Mitigation guide covering contextual output encoding, safe DOM APIs, sanitization, and CSP.
- Basic pytest checks for routes, security headers, and lab rendering modes.

## Requirements

- Python 3.11 or newer.
- Optional: Docker Engine and Docker Compose.
- Internet access is needed only to load the Tailwind Play CDN used for utility styling. The custom stylesheet supplies the core layout and visual styling.

## Run locally

```bash
python -m venv .venv

# Linux / WSL
source .venv/bin/activate

# Windows PowerShell
# .venv\Scripts\Activate.ps1

pip install -r requirements.txt
python app.py
```

Open <http://127.0.0.1:5000>.

## Run with Docker

```bash
docker compose up --build
```

Open <http://127.0.0.1:5000>. Stop with:

```bash
docker compose down
```

The published port is bound to `127.0.0.1` only. Keep it that way for the deliberately vulnerable lab.

## Test

```bash
pytest -q
```

## Lab behavior

### Reflected XSS

The vulnerable variant reflects the `q` query parameter into an HTML response without contextual output encoding. The secure variant uses Jinja's normal autoescaping. The test document is isolated by a sandboxed iframe and a restrictive response CSP.

### DOM-based XSS

The vulnerable variant reads the URL fragment and assigns it to `innerHTML`. The secure variant assigns the same value to `textContent`.

For a harmless proof-of-execution demonstration, use the built-in **Insert safe demo input** helper in the lab interface. It uses a small image error event to display an alert inside the isolated frame. No network destination or user data is involved.

## Architecture notes

- The main application and lab target documents are served by Flask.
- The main application embeds each lab target using an iframe with `sandbox="allow-scripts allow-modals"` and deliberately omits `allow-same-origin`.
- Lab responses use a CSP sandbox and deny external connections, forms, and base URL changes.
- Do not add `allow-same-origin`, remove the lab CSP, or expose the service on `0.0.0.0` for a public deployment.
- For production use, redesign the vulnerable lab hosting boundary rather than treating this demonstration setup as a production security architecture.

## Project scope

This is an MVP: no user accounts, database, cloud hosting, external target scanner, or scoreboard.
