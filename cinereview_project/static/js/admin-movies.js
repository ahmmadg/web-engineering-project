/* ==========================================================================
   CineReview Phase 3 — AJAX #4: Admin Movie Delete & Admin Role Management
   Owned by: Member 4 (Moneer Magdi)
   Plain fetch() with CSRF protection and safe DOM updates (no reload).
   ========================================================================== */

import { confirmDialog } from './dialog.js';

function getCsrfToken(form) {
    const input = form?.querySelector('[name=csrfmiddlewaretoken]')
        || document.querySelector('[name=csrfmiddlewaretoken]');
    if (input && input.value) {
        return input.value;
    }
    const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

function showBanner(containerId, text, type = 'info') {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.replaceChildren();
    const box = document.createElement('div');
    box.className = `alert alert--${type}`;
    box.setAttribute('role', 'alert');
    box.textContent = text;
    container.appendChild(box);
}

async function postAjax(url, form) {
    const csrfToken = getCsrfToken(form);
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'X-CSRFToken': csrfToken,
            'X-Requested-With': 'XMLHttpRequest'
        }
    });

    let data = {};
    try {
        data = await response.json();
    } catch {
        data = { ok: false, error: 'Server returned an unexpected response.' };
    }

    return { response, data };
}

/* --------------------------------------------------------------------------
   1. Manage Movies — Instant AJAX Delete with <dialog> confirmation
   -------------------------------------------------------------------------- */
function initManageMovies() {
    const tbody = document.getElementById('movies-table-body');
    if (!tbody) return;

    tbody.addEventListener('submit', (event) => {
        const form = event.target.closest('.js-delete-movie-form');
        if (!form) return;

        event.preventDefault();
        const title = form.dataset.movieTitle || 'this movie';
        const year = form.dataset.movieYear || '';
        const reviewCount = Number(form.dataset.reviewCount || 0);
        const reviewNote = reviewCount > 0
            ? `All ${reviewCount} review(s) for this movie will be deleted too.`
            : 'All reviews for this movie will be deleted too.';

        confirmDialog({
            title: 'Delete Movie Record',
            message: `Are you sure you want to delete "${title}"${year ? ` (${year})` : ''}? ${reviewNote} This action cannot be undone.`,
            confirmLabel: 'Delete Movie',
            onConfirm: async () => {
                try {
                    const { response, data } = await postAjax(form.action, form);
                    if (!response.ok || !data.ok) {
                        showBanner('page-message', data.error || 'Could not delete movie.', 'danger');
                        return;
                    }

                    const row = form.closest('tr');
                    if (row) row.remove();

                    const remaining = Number(data.remaining_count ?? tbody.querySelectorAll('tr').length);
                    const countEl = document.getElementById('movies-count-text');
                    if (countEl) {
                        countEl.textContent = `${remaining} Active Movie${remaining === 1 ? '' : 's'}`;
                    }

                    if (remaining === 0) {
                        const wrapper = document.getElementById('movies-table-wrapper');
                        const empty = document.getElementById('movies-empty-state');
                        if (wrapper) wrapper.hidden = true;
                        if (empty) empty.hidden = false;
                    }

                    showBanner('page-message', data.message || 'Movie deleted.', 'success');
                } catch {
                    showBanner('page-message', 'Network error while deleting movie. Please try again.', 'danger');
                }
            }
        });
    });
}

/* --------------------------------------------------------------------------
   2. Edit Movie Page — Confirm Delete using <dialog> before POST
   -------------------------------------------------------------------------- */
function initEditMovieDelete() {
    const deleteBtn = document.querySelector('.js-open-edit-delete');
    const deleteForm = document.getElementById('delete-movie-form');
    if (!deleteBtn || !deleteForm) return;

    deleteBtn.addEventListener('click', (event) => {
        event.preventDefault();
        const title = deleteBtn.dataset.movieTitle || 'this movie';
        const year = deleteBtn.dataset.movieYear || '';
        confirmDialog({
            title: 'Delete Movie Record',
            message: `Are you sure you want to delete "${title}"${year ? ` (${year})` : ''}? All reviews for this movie will be deleted too. This action cannot be undone.`,
            confirmLabel: 'Delete Movie',
            onConfirm: () => deleteForm.submit()
        });
    });
}

/* --------------------------------------------------------------------------
   3. Manage Admins — AJAX Promote / Demote / Delete Admin
   -------------------------------------------------------------------------- */
function toggleTableVisibility(bodyId, wrapperId, emptyId) {
    const body = document.getElementById(bodyId);
    const wrapper = document.getElementById(wrapperId);
    const empty = document.getElementById(emptyId);
    if (!body) return;
    const hasRows = body.querySelectorAll('tr').length > 0;
    if (wrapper) wrapper.hidden = !hasRows;
    if (empty) empty.hidden = hasRows;
}

function buildInlineActionForm(actionUrl, actionType, userId, username, btnClass, btnLabel, csrfToken) {
    const form = document.createElement('form');
    form.action = actionUrl;
    form.method = 'post';
    form.className = 'adm-inline-form js-admin-role-form';
    form.dataset.action = actionType;
    form.dataset.userId = String(userId);
    form.dataset.username = username;

    const csrfInput = document.createElement('input');
    csrfInput.type = 'hidden';
    csrfInput.name = 'csrfmiddlewaretoken';
    csrfInput.value = csrfToken;

    const button = document.createElement('button');
    button.type = 'submit';
    button.className = btnClass;
    button.textContent = btnLabel;

    form.append(csrfInput, button);
    return form;
}

function createAdminRow(user, csrfToken) {
    const tr = document.createElement('tr');
    tr.dataset.userId = String(user.id);

    const idTd = document.createElement('td');
    idTd.className = 'rv-cell-id';
    idTd.textContent = `#${user.id}`;

    const nameTd = document.createElement('td');
    nameTd.className = 'rv-cell-user';
    nameTd.textContent = user.username;

    const emailTd = document.createElement('td');
    emailTd.textContent = user.email;

    const roleTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge badge--admin';
    badge.textContent = 'Admin';
    roleTd.appendChild(badge);

    const actionsTd = document.createElement('td');
    actionsTd.style.textAlign = 'right';
    const wrap = document.createElement('div');
    wrap.className = 'adm-action-buttons';
    wrap.style.justifyContent = 'flex-end';

    wrap.append(
        buildInlineActionForm(
            `/movies/manage-admins/${encodeURIComponent(user.id)}/demote/`,
            'demote',
            user.id,
            user.username,
            'btn btn--secondary btn--sm',
            'Demote to User',
            csrfToken
        ),
        buildInlineActionForm(
            `/movies/manage-admins/${encodeURIComponent(user.id)}/delete/`,
            'delete',
            user.id,
            user.username,
            'btn btn--danger btn--sm',
            'Delete Admin',
            csrfToken
        )
    );
    actionsTd.appendChild(wrap);

    tr.append(idTd, nameTd, emailTd, roleTd, actionsTd);
    return tr;
}

function createUserRow(user, csrfToken) {
    const tr = document.createElement('tr');
    tr.dataset.userId = String(user.id);

    const idTd = document.createElement('td');
    idTd.className = 'rv-cell-id';
    idTd.textContent = `#${user.id}`;

    const nameTd = document.createElement('td');
    nameTd.className = 'rv-cell-user';
    nameTd.textContent = user.username;

    const emailTd = document.createElement('td');
    emailTd.textContent = user.email;

    const roleTd = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'badge badge--user';
    badge.textContent = 'User';
    roleTd.appendChild(badge);

    const actionsTd = document.createElement('td');
    actionsTd.style.textAlign = 'right';
    actionsTd.appendChild(
        buildInlineActionForm(
            `/movies/manage-admins/${encodeURIComponent(user.id)}/promote/`,
            'promote',
            user.id,
            user.username,
            'btn btn--primary btn--sm',
            'Promote to Admin',
            csrfToken
        )
    );

    tr.append(idTd, nameTd, emailTd, roleTd, actionsTd);
    return tr;
}

function initManageAdmins() {
    const page = document.querySelector('[data-page="manage-admins"]');
    if (!page) return;

    const executeRoleAction = async (form, action) => {
        const csrfToken = getCsrfToken(form);
        try {
            const { response, data } = await postAjax(form.action, form);
            if (!response.ok || !data.ok) {
                showBanner('admins-message', data.error || 'Action failed.', 'danger');
                return;
            }

            const row = form.closest('tr');
            if (row) row.remove();

            if ((action === 'promote' || action === 'approve-request') && data.user) {
                document.getElementById('admins-table-body')?.appendChild(createAdminRow(data.user, csrfToken));
            } else if ((action === 'demote' || action === 'reject-request') && data.user) {
                document.getElementById('users-table-body')?.appendChild(createUserRow(data.user, csrfToken));
            }

            toggleTableVisibility('pending-table-body', 'pending-table-wrapper', 'pending-empty-state');
            toggleTableVisibility('admins-table-body', 'admins-table-wrapper', 'admins-empty-state');
            toggleTableVisibility('users-table-body', 'users-table-wrapper', 'users-empty-state');

            const pendingCountEl = document.getElementById('pending-requests-count-text');
            if (pendingCountEl && typeof data.pending_requests_count === 'number') {
                pendingCountEl.textContent = `${data.pending_requests_count} Pending Request${data.pending_requests_count === 1 ? '' : 's'}`;
            }

            const countEl = document.getElementById('admins-count-text');
            if (countEl && typeof data.admins_count === 'number') {
                countEl.textContent = `${data.admins_count} Administrator${data.admins_count === 1 ? '' : 's'}`;
            }

            showBanner('admins-message', data.message || 'Account updated.', 'success');
        } catch {
            showBanner('admins-message', 'Network error while updating account. Please try again.', 'danger');
        }
    };

    page.addEventListener('submit', (event) => {
        const form = event.target.closest('.js-admin-role-form');
        if (!form) return;

        event.preventDefault();
        const action = form.dataset.action;
        const username = form.dataset.username || 'this user';

        if (action === 'delete') {
            confirmDialog({
                title: 'Delete Administrator',
                message: `Are you sure you want to delete administrator "${username}"? Movies created by this admin will stay in the database.`,
                confirmLabel: 'Delete Admin',
                onConfirm: () => executeRoleAction(form, action)
            });
            return;
        }

        if (action === 'reject-request') {
            confirmDialog({
                title: 'Reject Admin Request',
                message: `Reject Administrator request for "${username}"? They will keep their standard User account.`,
                confirmLabel: 'Reject Request',
                onConfirm: () => executeRoleAction(form, action)
            });
            return;
        }

        executeRoleAction(form, action);
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initManageMovies();
    initEditMovieDelete();
    initManageAdmins();
});
