/* ==========================================================================
   CineReview Phase 3 — AJAX #3: Instant Review Moderation  (Member 3)
   Plain fetch() only. No libraries, no page reload.

   POST /reviews/<id>/moderate/   (Accept / Reject a Pending review)
   POST /reviews/<id>/delete/     (Super Admin: delete any review)

   Every request sends  Accept: application/json  and  X-CSRFToken.
   The SERVER validates role, Pending state and the required rejection note;
   this script only updates the changed row/counters or shows the error.
   Text is always written with textContent (review text can never inject HTML).
   ========================================================================== */

import { confirmDialog } from './dialog.js';

const page = document.querySelector('[data-page="manage-reviews"]');

if (page) {
    const messageBox = document.getElementById('page-message');
    const tbody = document.getElementById('review-rows');
    const activeFilter = page.dataset.statusFilter || '';

    /* ---------------------------------------------------------------- helpers */
    function getCsrfToken(form) {
        const input = form.querySelector('[name=csrfmiddlewaretoken]')
            || document.querySelector('[name=csrfmiddlewaretoken]');
        if (input && input.value) return input.value;
        const match = document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/);
        return match ? decodeURIComponent(match[1]) : '';
    }

    function showMessage(text, type) {
        messageBox.replaceChildren();
        if (!text) return;
        const box = document.createElement('div');
        box.className = `alert alert--${type}`;
        box.setAttribute('role', 'alert');
        box.textContent = text;
        messageBox.appendChild(box);
    }

    // NOTE: use form.getAttribute('action'), never form.action: the moderation form has
    // buttons named "action", which shadow the form's own .action property in the DOM.
    async function postJson(form, fields) {
        const url = form.getAttribute('action');
        const body = new FormData();
        Object.entries(fields || {}).forEach(([key, value]) => body.append(key, value));

        let response;
        try {
            response = await fetch(url, {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRFToken': getCsrfToken(form),
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body,
                credentials: 'same-origin',
            });
        } catch {
            return { ok: false, data: { error: 'Network error. Please check your connection and try again.' } };
        }

        let data;
        try {
            data = await response.json();
        } catch {
            // Not JSON (e.g. Django's HTML CSRF-failure page when the page is outdated).
            data = {
                error: response.status === 403
                    ? 'Your session or this page has expired. Please reload the page and log in again.'
                    : 'The server sent an unexpected response.',
            };
        }
        return { ok: response.ok && data.ok === true, data };
    }

    function setBusy(form, busy) {
        form.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
    }

    function updateCounters(counts) {
        if (!counts) return;
        const map = { total: 'count-total', approved: 'count-approved', pending: 'count-pending', rejected: 'count-rejected' };
        Object.entries(map).forEach(([key, id]) => {
            const el = document.getElementById(id);
            if (el && typeof counts[key] === 'number') el.textContent = String(counts[key]);
        });
    }

    function refreshListState() {
        const rows = tbody.querySelectorAll('tr').length;
        const wrapper = document.getElementById('review-table-wrapper');
        const empty = document.getElementById('review-empty');
        if (wrapper) wrapper.hidden = rows === 0;
        if (empty) empty.hidden = rows !== 0;

        const countEl = document.getElementById('filter-count');
        if (countEl) {
            const noun = rows === 1 ? 'review' : 'reviews';
            countEl.textContent = activeFilter
                ? `Showing ${rows} ${activeFilter} ${noun}`
                : `Showing all ${rows} ${noun}`;
        }
    }

    /* ------------------------------------------------------- row DOM updates */
    function updateRowAfterModeration(row, review) {
        const statusCell = row.querySelector('.js-status-cell');
        const badge = document.createElement('span');
        badge.className = `badge badge--${review.status.toLowerCase()}`;
        badge.textContent = review.status;
        statusCell.replaceChildren(badge);

        const note = document.createElement('p');
        note.className = 'rv-review-note js-decision-note';
        note.textContent = review.status === 'Rejected'
            ? `Rejected: ${review.rejection_message}`
            : 'Approved and public.';
        row.querySelector('.js-moderate-form').replaceWith(note);
    }

    /* ------------------------------------------------------------ Accept / Reject */
    function showRejectBox(form) {
        const box = form.querySelector('textarea[name="rejection_message"]');
        box.hidden = false;
        box.required = true; // required only while rejecting
        form.querySelector('[data-role="cancel-reject"]').hidden = false;
        form.querySelector('button[value="reject"]').textContent = '✖ Confirm reject';
        box.focus();
    }

    function hideRejectBox(form) {
        const box = form.querySelector('textarea[name="rejection_message"]');
        box.hidden = true;
        box.required = false;
        box.value = '';
        form.querySelector('[data-role="cancel-reject"]').hidden = true;
        form.querySelector('button[value="reject"]').textContent = '✖ Reject';
    }

    async function moderate(form, action) {
        const row = form.closest('tr');
        const box = form.querySelector('textarea[name="rejection_message"]');
        const fields = { action };
        if (action === 'reject') fields.rejection_message = box.value;

        setBusy(form, true);
        const { ok, data } = await postJson(form, fields);
        setBusy(form, false);

        if (!ok) {
            showMessage(data.error || 'Could not moderate this review.', 'danger');
            return; // row stays exactly as it was so the admin can fix the text
        }

        updateCounters(data.counts);
        showMessage(data.message, 'success');

        if (activeFilter && activeFilter !== data.review.status) {
            row.remove(); // no longer matches the active status filter
            refreshListState();
        } else {
            updateRowAfterModeration(row, data.review);
        }
    }

    tbody.addEventListener('click', (event) => {
        const cancel = event.target.closest('[data-role="cancel-reject"]');
        if (cancel) {
            hideRejectBox(cancel.closest('form'));
            return;
        }

        const button = event.target.closest('.js-moderate-form button[name="action"]');
        if (!button) return;
        event.preventDefault();

        const form = button.closest('.js-moderate-form');
        const action = button.value;

        if (action === 'accept') {
            moderate(form, 'accept');
            return;
        }

        const box = form.querySelector('textarea[name="rejection_message"]');
        if (box.hidden) { // first click on Reject opens the (required) message box
            showRejectBox(form);
            return;
        }
        if (!box.value.trim()) { // quick client hint; the server re-validates anyway
            showMessage('A rejection message is required.', 'danger');
            box.focus();
            return;
        }
        moderate(form, 'reject');
    });

    /* ---------------------------------------------------- Super Admin: delete */
    tbody.addEventListener('submit', (event) => {
        const form = event.target.closest('.js-delete-review-form');
        if (!form) return;
        event.preventDefault();

        const reviewId = form.dataset.reviewId;
        confirmDialog({
            title: 'Delete this review?',
            message: `Review #${reviewId} will be deleted permanently. This cannot be undone.`,
            confirmLabel: 'Delete Review',
            onConfirm: async () => {
                setBusy(form, true);
                const { ok, data } = await postJson(form);
                setBusy(form, false);
                if (!ok) {
                    showMessage(data.error || 'Could not delete this review.', 'danger');
                    return;
                }
                form.closest('tr').remove();
                updateCounters(data.counts);
                refreshListState();
                showMessage(data.message, 'success');
            },
        });
    });

    /* ------------------------------------------- status filter (Super Admin) */
    const filterForm = document.getElementById('filter-form');
    if (filterForm) {
        filterForm.querySelector('select').addEventListener('change', () => filterForm.submit());
    }
}
