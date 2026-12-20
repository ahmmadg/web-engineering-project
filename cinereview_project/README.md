# CineReview — Phase 3 (Django + SQLite + Plain AJAX)

Web Engineering (2026/2027) • Cairo University FCAI • Project 2 • Phase 3

## Quick Setup (Local)

```powershell
cd cinereview_project
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py makemigrations
python manage.py migrate
python manage.py seed_superadmin
python manage.py runserver
```

> **Note:** Django Admin (`/admin/`) is intentionally **disabled** per Phase 3 rules.

## Default Seeded Super Admin Account

Created idempotently by `python manage.py seed_superadmin` (only if no `super_admin` exists):

- **Username:** `superAdmin`
- **Email:** `superadmin@cinereview.local`
- **Password:** `SuperAdmin123`
- **Role:** `super_admin`

You can override these via environment variables before running the seed command:
`CINEREVIEW_SUPERADMIN_USERNAME`, `CINEREVIEW_SUPERADMIN_EMAIL`, `CINEREVIEW_SUPERADMIN_PASSWORD`.

## Member 1 — Ahmad Hassan (20236003) Deliverables

- `cinereview/`: `settings.py` (`AUTH_USER_MODEL = 'accounts.User'`), `urls.py` (no `/admin/`), `wsgi.py`, `asgi.py`
- `accounts/`:
  - `models.py`: Custom `User` model (`username` 3–20 `[A-Za-z0-9_]+`, case-insensitive unique `username` & `email`, `role` in `user | admin | super_admin`, hashed password)
  - `forms.py`: `SignUpForm` (server-side pattern, password strength, password match, case-insensitive uniqueness, allows `user`/`admin` only) and `LoginForm` (username/email login, generic `'Invalid username or password'` on failure)
  - `decorators.py`: `@role_required(allowed_roles)` (redirect/401 JSON for unauthenticated, `access_denied.html`/403 JSON for wrong role)
  - `views.py` & `urls.py`: `home`, `signup`, `login`, `logout`, `super_dashboard`, `access_denied`, and `check_availability` (AJAX #1)
  - `management/commands/seed_superadmin.py`: Idempotent `super_admin` seeder
  - `templatetags/cinereview_tags.py`: Safe URL resolution (`nav_url`) & active link helper (`is_nav_active`)
  - `tests.py`: Automated tests covering models, forms, views, RBAC decorator, seeding, and AJAX #1
- `templates/`: `base.html` (shared dynamic navbar for Visitor, User, Admin, Super Admin), `home.html`, `access_denied.html`, `accounts/login.html`, `accounts/signup.html`, `accounts/super_dashboard.html`
- `static/`: Phase 1/2 CSS preserved in `static/css/` (plus `phase3.css`), hero image in `static/images/`, and `static/js/signup-check.js`

### Shared Team Integration Notes

- `INSTALLED_APPS` in `cinereview/settings.py` and `urlpatterns` in `cinereview/urls.py` automatically detect and mount `movies` and `reviews` once teammates add those apps.
- `home_view` dynamically queries `movies.Movie` (and annotates approved `reviews.Review` averages/counts when installed).
- `super_dashboard_view` dynamically displays live ORM counts for `accounts.User`, `movies.Movie`, and `reviews.Review`.
- `templates/base.html` safely resolves teammate named URLs (`movies:movies_list`, `movies:manage_movies`, `movies:add_movie`, `movies:manage_users`, `movies:manage_admins`, `reviews:my_reviews`, `reviews:manage_reviews`) and falls back to their contract paths before merge.

## AJAX Documentation (Plain `fetch()` Only)

### AJAX #1 — Live Username & Email Availability Check (Member 1)

- **Endpoint:** `GET /accounts/check-availability/?field=username|email&value=<input>`
- **Client Script:** `static/js/signup-check.js` (vanilla JS `fetch()`, debounced on `input` and triggered on `blur`)
- **Request Headers:** `Accept: application/json`
- **DOM Update:** Updates `#username-error` or `#email-error` inline without page reload (`aria-invalid` toggled accordingly).
- **Server Responses:**
  - `200 OK` (available):
    ```json
    {"ok": true, "field": "username", "available": true, "message": "Username is available."}
    ```
  - `200 OK` (already taken, case-insensitive check):
    ```json
    {"ok": true, "field": "username", "available": false, "message": "That username is already taken."}
    ```
  - `400 Bad Request` (invalid field name, empty value, bad username pattern/length, or invalid email syntax):
    ```json
    {"ok": false, "error": "Use 3 to 20 letters, numbers, or underscores."}
    ```
- **Failure Handling:** Displays the server error message inline (or a graceful fallback notice on network errors). Server-side validation in `SignUpForm` remains authoritative on form submit.

## Running Tests

```powershell
python manage.py test accounts
```
