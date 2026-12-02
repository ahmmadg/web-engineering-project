/*
 * manage-reviews.js  --  MEMBER 3: "Manage Reviews" page.
 *
 * ADMIN       sees every review and can Accept or Reject the Pending ones.
 *             Rejecting needs a message (the box appears when Reject is clicked).
 * SUPER ADMIN does the same, PLUS can delete any review and can filter by status.
 *
 * The permissions are enforced inside reviews.js; this page only decides which
 * buttons to draw.
 */
import { requireRole, getCurrentUser } from '../sessions.js';
import {
    getAllReviews, countReviewsByStatus, approveReview, rejectReview, deleteReview, STATUS, RULES,
} from '../reviews.js';
import { confirmDialog } from '../dialog.js';
import storage from '../storage.js';
import { el, clear, makeStars, makeBadge, lookupMovie, lookupUsername, movieDetailsUrl, showNotice } from '../review-render.js';

// 1) Guard first: admins and super admins only.
// (This page does its own guard instead of route-guard.js, because route-guard.js
//  accepts only ONE role and the super admin must be allowed in too.)
const allowed = requireRole(['admin', 'super_admin']);

if (allowed) {
    const isSuperAdmin = getCurrentUser().role === 'super_admin';
    const summaryBox = document.getElementById('review-summary');
    const tableBody = document.getElementById('review-rows');
    const emptyBox = document.getElementById('review-empty');
    const messageBox = document.getElementById('page-message');
    const filterBar = document.getElementById('filter-bar');
    const filterSelect = document.getElementById('status-filter');
    const filterCount = document.getElementById('filter-count');

    // The status filter belongs to the super admin part of the assignment.
    filterBar.hidden = !isSuperAdmin;
    filterSelect.addEventListener('change', drawPage);

    drawPage();

    // ONE click listener for all buttons in the table (they are created by JS).
    tableBody.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const row = button.closest('tr');
        const reviewId = Number(row.dataset.reviewId);
        const action = button.dataset.action;

        if (action === 'approve') {
            finish(approveReview(reviewId));
        } else if (action === 'reject') {
            startOrConfirmReject(row, reviewId);
        } else if (action === 'cancel-reject') {
            hideRejectBox(row);
        } else if (action === 'delete') {
            confirmDialog({
                title: 'Delete this review?',
                message: 'Review #' + reviewId + ' will be deleted permanently. This cannot be undone.',
                onConfirm: () => finish(deleteReview(reviewId)),
            });
        }
    });

    // Shows the result message and redraws the table + counters.
    function finish(result) {
        showNotice(messageBox, result.message, result.ok ? 'success' : 'danger');
        drawPage();
    }

    // First click on Reject opens the message box (and makes it required).
    // Second click sends the rejection.
    function startOrConfirmReject(row, reviewId) {
        const noteBox = row.querySelector('textarea');
        if (noteBox.hidden) {
            noteBox.hidden = false;
            noteBox.required = true; // required only while rejecting
            row.querySelector('[data-action="cancel-reject"]').hidden = false;
            row.querySelector('[data-action="reject"]').textContent = '✖ Confirm reject';
            noteBox.focus();
            return;
        }
        if (!noteBox.reportValidity()) return; // empty or too long -> browser message
        const result = rejectReview(reviewId, noteBox.value);

        // If the message was refused (for example only spaces) but the review is still
        // Pending, keep the box open so the admin can fix the text. Otherwise redraw.
        const stillPending = storage.getById('reviews', reviewId)?.status === STATUS.PENDING;
        if (!result.ok && stillPending) {
            showNotice(messageBox, result.message, 'danger');
            return;
        }
        finish(result);
    }

    function hideRejectBox(row) {
        const noteBox = row.querySelector('textarea');
        noteBox.hidden = true;
        noteBox.required = false;
        noteBox.value = '';
        row.querySelector('[data-action="cancel-reject"]').hidden = true;
        row.querySelector('[data-action="reject"]').textContent = '✖ Reject';
    }

    function drawPage() {
        drawSummary();

        const chosenStatus = isSuperAdmin ? filterSelect.value : '';
        const reviews = getAllReviews(chosenStatus);

        clear(tableBody);
        reviews.forEach((review) => tableBody.appendChild(buildRow(review, isSuperAdmin)));

        emptyBox.hidden = reviews.length > 0;
        filterCount.textContent = chosenStatus
            ? 'Showing ' + reviews.length + ' ' + chosenStatus + ' review(s)'
            : 'Showing all ' + reviews.length + ' review(s)';
    }

    function drawSummary() {
        const counts = countReviewsByStatus();
        clear(summaryBox);
        [
            ['', 'Total Reviews', counts.total],
            ['approved', 'Approved', counts.Approved],
            ['pending', 'Pending', counts.Pending],
            ['rejected', 'Rejected', counts.Rejected],
        ].forEach(([kind, label, count]) => {
            const box = el('div', 'rv-summary-item' + (kind ? ' rv-summary-item--' + kind : ''));
            box.appendChild(el('span', 'rv-summary-number', String(count)));
            box.appendChild(el('span', 'rv-summary-label', label));
            summaryBox.appendChild(box);
        });
    }
}

// One table row for one review.
function buildRow(review, isSuperAdmin) {
    const movie = lookupMovie(review.movieId);
    const row = el('tr');
    row.id = 'review-' + review.id;
    row.dataset.reviewId = String(review.id);

    row.appendChild(el('td', 'rv-cell-id', '#' + review.id));
    row.appendChild(el('td', 'rv-cell-user', lookupUsername(review.userId)));

    const movieCell = el('td', 'rv-cell-movie');
    if (movie) {
        const link = el('a', '', movie.title);
        link.href = movieDetailsUrl(movie.id);
        movieCell.appendChild(link);
        movieCell.appendChild(el('small', '', movie.genre + ' • ' + movie.releaseYear));
    } else {
        movieCell.textContent = '(movie removed)';
    }
    row.appendChild(movieCell);

    const ratingCell = el('td');
    ratingCell.appendChild(makeStars(review.rating));
    row.appendChild(ratingCell);

    row.appendChild(el('td', 'rv-cell-review', review.comment));

    const statusCell = el('td');
    statusCell.appendChild(makeBadge(review.status));
    row.appendChild(statusCell);

    row.appendChild(buildModerationCell(review, isSuperAdmin));
    return row;
}

function buildModerationCell(review, isSuperAdmin) {
    const cell = el('td', 'rv-cell-moderation');
    const box = el('div', 'table-actions');
    cell.appendChild(box);

    if (review.status === STATUS.PENDING) {
        // Message box: hidden until Reject is clicked, then required.
        const noteBox = el('textarea');
        noteBox.id = 'note-' + review.id;
        noteBox.name = 'rejectionMessage';
        noteBox.rows = 2;
        noteBox.maxLength = RULES.rejectionMax;
        noteBox.placeholder = 'Message for the author (required when rejecting)';
        noteBox.setAttribute('aria-label', 'Rejection message for review #' + review.id);
        noteBox.hidden = true;
        box.appendChild(noteBox);

        const buttons = el('div', 'rv-btn-row');
        buttons.appendChild(makeButton('btn btn--success btn--sm', '✔ Accept', 'approve'));
        buttons.appendChild(makeButton('btn btn--danger btn--sm', '✖ Reject', 'reject'));
        const cancel = makeButton('btn btn--secondary btn--sm', 'Cancel', 'cancel-reject');
        cancel.hidden = true;
        buttons.appendChild(cancel);
        box.appendChild(buttons);
    } else {
        // Approved / Rejected reviews can't be decided again.
        box.appendChild(el('p', 'rv-review-note', review.status === STATUS.REJECTED
            ? 'Rejected. Message sent to the author: ' + review.rejectionMessage
            : 'Already approved.'));
    }

    if (isSuperAdmin) {
        const buttons = el('div', 'rv-btn-row');
        buttons.appendChild(makeButton('btn btn--danger btn--sm', '🗑 Delete', 'delete'));
        box.appendChild(buttons);
    }
    return cell;
}

function makeButton(className, text, action) {
    const button = el('button', className, text);
    button.type = 'button';
    button.dataset.action = action;
    return button;
}
