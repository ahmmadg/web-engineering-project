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

### AJAX #2 — Live Movie Search & Filter (Member 2)

- **Endpoint:** `GET /movies/api/search/?id=&title=&genre=&release_year=&director=` (roles: `user`, `admin`, `super_admin`)
- **Client Script:** `static/js/movie-search.js` (vanilla JS `fetch()`, debounced `input` on text/number fields and `change` on selects, `Accept: application/json`)
- **DOM Update:** Replaces `#movies-grid` cards, updates `#results-count`, and toggles `#movies-empty-state` without reloading the page.
- **Server Responses:**
  - `200 OK`: `{"ok": true, "count": <int>, "movies": [{"id", "title", "genre", "release_year", "director", "avg_rating", "review_count", "detail_url", "monogram"}]}`
  - `400 Bad Request` / `401` / `403`: `{"ok": false, "error": "..."}`
- **Failure Handling:** Displays the server error message (or a network error notice) inside `#search-error-banner`.

### AJAX #3 — Instant Review Moderation & Delete (Member 3)

- **Endpoints:**
  - `POST /reviews/<review_id>/moderate/` (roles: `admin`, `super_admin`) — approves or rejects a `Pending` review (`action=approve|reject`, `rejection_message` required on reject).
  - `POST /reviews/<review_id>/delete/` (roles: owner `user` or `super_admin`) — deletes a review and returns updated moderation counts.
- **Client Script:** `static/js/manage-reviews.js` (ES module using `dialog.js` and plain `fetch()` with `Accept: application/json` and `X-CSRFToken`)
- **DOM Update:** Updates the review status badge/row, summary counters (`#count-total`, `#count-approved`, `#count-pending`, `#count-rejected`), and filter count without reloading; all text is written with `textContent`.
- **Failure Handling:** Server enforces role, `Pending` state, and required rejection message, returning `400`/`401`/`403`/`404` JSON `{"ok": false, "error": "..."}` shown inside `#page-message`.

### AJAX #4 — Instant Movie Delete & Admin Role Management (Member 4)

- **Endpoints:**
  - `POST /movies/admin/<movie_id>/delete/` (roles: `admin`, `super_admin`) — deletes the movie (ORM cascades all reviews) and returns `remaining_count` & `deleted_reviews_count`.
  - `POST /movies/manage-admins/<user_id>/approve-request/` (role: `super_admin`) — approves a pending Administrator sign-up request (`role='admin'`, `admin_request_status='Approved'`).
  - `POST /movies/manage-admins/<user_id>/reject-request/` (role: `super_admin`) — rejects a pending Administrator sign-up request (keeps `role='user'`, sets `admin_request_status='Rejected'`).
  - `POST /movies/manage-admins/<user_id>/promote/` (role: `super_admin`) — promotes a standard `user` to `admin`.
  - `POST /movies/manage-admins/<user_id>/demote/` (role: `super_admin`) — demotes a regular `admin` to `user`.
  - `POST /movies/manage-admins/<user_id>/delete/` (role: `super_admin`) — deletes a regular `admin` (movies kept via `created_by = SET_NULL`).
- **Assumption (Security Enhancement):** Public sign-up never grants immediate `admin` privileges. Selecting **Administrator** creates a standard `user` account with `admin_request_status = 'Pending'` until a `super_admin` approves it on `/movies/manage-admins/`.
- **Client Scripts:** `static/js/dialog.js` (reusable native `<dialog>` confirmation modal) and `static/js/admin-movies.js` (plain `fetch()` with `Accept: application/json` and `X-CSRFToken`).
- **DOM Update:** Removes/moves the affected table row and updates count badges & empty states without reloading the page.
- **Failure Handling:** Returns `401`/`403`/`404`/`400` JSON `{"ok": false, "error": "..."}` and displays an inline error alert banner.

## Running Tests

```powershell
python manage.py test accounts movies reviews
```
