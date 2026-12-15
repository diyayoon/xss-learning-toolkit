# Team integration contract

This file helps the three workstreams integrate without overwriting each other's code.

## Shared ownership

- `templates/base.html`: shared navigation, page shell, footer, and common JS/CSS includes. Coordinate any edits here.
- `static/css/style.css`: shared design system and page styling. Use component-specific class prefixes where practical.
- `static/js/app.js`: shared navigation behavior and lab mode controller. Do not replace this file wholesale when adding lab features.
- `app.py`: shared Flask routes and response security headers. Coordinate changes before editing.

## Workstream A — Frontend and learning experience

Primary files:

- `templates/index.html`
- `templates/learn.html`
- `templates/labs.html`
- `templates/mitigation.html`
- `templates/base.html`
- `static/css/style.css`
- `static/js/app.js`

Keep the top navigation labels and route names stable unless the team agrees to change them.

## Workstream B — Reflected XSS

Primary files:

- `templates/labs/reflected_target.html`
- Reflected target route in `app.py`
- Reflected test cases in `tests/test_lab.py`

The existing interface calls:

`/lab/reflected/target?mode=secure&q=<URL-encoded-input>`

Allowed modes are `vulnerable` and `secure`. The secure mode must use context-appropriate output encoding. The vulnerable mode is intentionally unsafe and must remain inside the isolated target document.

## Workstream C — DOM-based XSS and security

Primary files:

- `templates/labs/dom_target.html`
- DOM target route in `app.py`
- DOM test cases in `tests/test_lab.py`

The existing interface calls:

`/lab/dom/target?mode=secure#<URL-encoded-input>`

Allowed modes are `vulnerable` and `secure`. The intended comparison is an unsafe DOM sink versus a safe text-only sink for a plain-text output requirement.

## Non-negotiable isolation boundary

The lab iframe in `templates/lab_detail.html` uses:

`sandbox="allow-scripts allow-modals"`

Do not add `allow-same-origin`. The target responses also receive a restrictive CSP with a sandbox directive, no external connections, no form submission, and no base URL changes. Do not remove or weaken these controls to make a demo work. Fix the demo within the existing boundary.

## Integration checklist

- Keep target route names and query contracts stable.
- Reuse the same input when switching modes.
- Confirm that the vulnerable and secure variants execute different code paths.
- Verify the secure variant with tests, not only a green status label.
- Test all navigation links and both lab pages after merging.
- Keep the app bound to localhost on the host machine.
