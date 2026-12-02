/*
 * my-reviews.js  --  MEMBER 3: "My Reviews" page (user only).
 * Lists the logged-in user's reviews with movie title, rating, status and the
 * rejection message. Edit and delete are for the user's OWN reviews only
 * (reviews.js re-checks that, the buttons are just a convenience).
 */
import { requireRole } from '../sessions.js';
import { getMyReviews, deleteReview, STATUS } from '../reviews.js';
import { confirmDialog } from '../dialog.js';
import { el, clear, makeStars, makeBadge, lookupMovie, movieMeta, movieDetailsUrl, showNotice, safeDate } from '../review-render.js';

// 1) The guard runs first. Guests and other roles are sent away.
// (requireRole from sessions.js returns true when the visitor may stay.)
const allowed = requireRole(['user']);

const summaryBox = document.getElementById('review-summary');
const listBox = document.getElementById('review-list');
const emptyBox = document.getElementById('review-empty');
const hintBox = document.getElementById('review-hint');
const messageBox = document.getElementById('page-message');

if (allowed) {
    drawPage();

    // One click listener for every Delete button (buttons are created by JS).
    listBox.addEventListener('click', (event) => {
        const button = event.target.closest('[data-delete-review]');
        if (!button) return;
        const reviewId = Number(button.dataset.deleteReview);
        const movie = lookupMovie(button.dataset.movieId);
        confirmDialog({
            title: 'Delete this review?',
            message: 'Your review of "' + (movie ? movie.title : 'this movie') + '" will be deleted permanently.',
            onConfirm: () => {
                const result = deleteReview(reviewId); // ownership is checked inside
                showNotice(messageBox, result.message, result.ok ? 'success' : 'danger');
                drawPage();
            },
        });
    });
}

function drawPage() {
    const reviews = getMyReviews();
    drawSummary(reviews);

    clear(listBox);
    reviews.forEach((review) => listBox.appendChild(buildCard(review)));

    emptyBox.hidden = reviews.length > 0;
    hintBox.hidden = reviews.length === 0;
    hintBox.textContent = 'Showing all ' + reviews.length + ' of your reviews.';
}

// Total / Approved / Pending / Rejected boxes at the top.
function drawSummary(reviews) {
    clear(summaryBox);
    const boxes = [
        ['', 'Total Reviews', reviews.length],
        ['approved', 'Approved', reviews.filter((r) => r.status === STATUS.APPROVED).length],
        ['pending', 'Pending', reviews.filter((r) => r.status === STATUS.PENDING).length],
        ['rejected', 'Rejected', reviews.filter((r) => r.status === STATUS.REJECTED).length],
    ];
    boxes.forEach(([kind, label, count]) => {
        const box = el('div', 'rv-summary-item' + (kind ? ' rv-summary-item--' + kind : ''));
        box.appendChild(el('span', 'rv-summary-number', String(count)));
        box.appendChild(el('span', 'rv-summary-label', label));
        summaryBox.appendChild(box);
    });
}

// One review card (same classes as the Phase 1 design).
function buildCard(review) {
    const movie = lookupMovie(review.movieId);
    const movieTitle = movie ? movie.title : '(movie removed)';

    const card = el('article', 'rv-review-card rv-review-card--' + review.status.toLowerCase());
    card.id = 'review-' + review.id;

    const thumb = el('div', 'rv-thumb', movieTitle);
    thumb.setAttribute('aria-hidden', 'true');
    card.appendChild(thumb);

    const main = el('div', 'rv-review-main');
    card.appendChild(main);

    // Title + status badge
    const head = el('div', 'rv-review-head');
    const titleBlock = el('div');
    const heading = el('h2', 'rv-movie-title');
    if (movie) {
        const link = el('a', '', movieTitle);
        link.href = movieDetailsUrl(movie.id);
        heading.appendChild(link);
    } else {
        heading.textContent = movieTitle;
    }
    titleBlock.appendChild(heading);
    titleBlock.appendChild(el('p', 'rv-movie-meta', movieMeta(movie)));
    head.appendChild(titleBlock);
    head.appendChild(makeBadge(review.status));
    main.appendChild(head);

    // Stars + date
    const ratingLine = el('div', 'rv-rating-line');
    ratingLine.appendChild(makeStars(review.rating));
    ratingLine.appendChild(el('span', 'rating-value', review.rating + '.0 / 5'));
    const time = el('time', '', 'Submitted ' + safeDate(review.reviewDate));
    time.setAttribute('datetime', review.reviewDate);
    ratingLine.appendChild(time);
    main.appendChild(ratingLine);

    main.appendChild(el('p', 'rv-review-text', review.comment));

    // Status note (the rejection message is only shown when there is one)
    if (review.status === STATUS.PENDING) {
        main.appendChild(el('p', 'rv-review-note', '⏳ Waiting for an administrator to moderate this review.'));
    } else if (review.status === STATUS.APPROVED) {
        main.appendChild(el('p', 'rv-review-note', '✔ Published: visible to everyone on the movie page.'));
    } else if (review.status === STATUS.REJECTED) {
        const alertBox = el('div', 'alert alert--danger');
        alertBox.setAttribute('role', 'alert');
        alertBox.appendChild(el('strong', '', 'Rejected by moderator'));
        alertBox.appendChild(document.createTextNode(review.rejectionMessage || 'No message was left.'));
        main.appendChild(alertBox);
    }

    // Buttons
    const actions = el('div', 'rv-review-actions');
    const editLink = el('a', review.status === STATUS.REJECTED ? 'btn btn--primary btn--sm' : 'btn btn--secondary btn--sm',
        review.status === STATUS.REJECTED ? 'Revise & Resubmit' : 'Edit Review');
    editLink.href = 'submit-review.html?review_id=' + review.id;
    actions.appendChild(editLink);
    if (movie) {
        const viewLink = el('a', 'btn btn--secondary btn--sm', 'View Movie');
        viewLink.href = movieDetailsUrl(movie.id);
        actions.appendChild(viewLink);
    }
    const deleteButton = el('button', 'btn btn--danger btn--sm', 'Delete');
    deleteButton.type = 'button';
    deleteButton.dataset.deleteReview = String(review.id);
    deleteButton.dataset.movieId = String(review.movieId);
    actions.appendChild(deleteButton);
    main.appendChild(actions);

    return card;
}
