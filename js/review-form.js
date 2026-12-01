/*
 * review-form.js  --  MEMBER 3: the review form, built once and used in two places:
 *   1. Movie Details page   (movie is fixed, the form sits in #review-form-mount)
 *   2. Submit Review page   (the user also picks the movie from a list)
 *
 * mountReviewForm(container, options)
 *   options.movieId        movie to review (Movie Details page)
 *   options.reviewId       edit this review (Submit Review page, from "Edit" links)
 *   options.allowMovieSelect  true = show a "Movie" drop-down (Submit Review page)
 *   options.onSaved(result)   called after a successful save; if missing the
 *                             component just redraws itself with the new status
 *
 * All real rules live in reviews.js; this file only collects the input, shows
 * the HTML5 validation messages and displays whatever reviews.js answers.
 */
import storage from './storage.js';
import { getCurrentUser } from './sessions.js';
import {
    submitReview, updateReview, getMyReviewForMovie, getMyReviews, STATUS, RULES,
} from './reviews.js';
import { el, clear, makeBadge, showNotice } from './review-render.js';

const RATING_LABELS = ['Poor', 'Weak', 'Good', 'Great', 'Masterpiece'];

export function mountReviewForm(container, options = {}) {
    const session = getCurrentUser(); // { userId, role } or null

    // Only normal users write reviews. Admins just don't get a form.
    // (reviews.js checks the role again, against the stored account.)
    if (!session || session.role !== 'user') {
        clear(container);
        container.appendChild(el('p', 'rf-note', 'Only registered users can write reviews.'));
        return;
    }
    draw(container, options);
}

// ---------------------------------------------------------------------------
// Decide what to show and draw it
// ---------------------------------------------------------------------------
function draw(container, options, forceForm = false) {
    clear(container);

    // Which review (if any) are we editing, and which movie is it about?
    let review = null;
    if (options.reviewId) {
        review = getMyReviews().find((r) => r.id === Number(options.reviewId)) || null;
        if (!review) {
            container.appendChild(el('p', 'rf-alert rf-alert--danger', 'This review was not found, or it is not yours.'));
            return;
        }
    } else if (options.movieId) {
        review = getMyReviewForMovie(options.movieId);
    }
    const movieId = review ? review.movieId : Number(options.movieId) || null;

    if (!options.allowMovieSelect && !storage.getById('movies', Number(movieId))) {
        container.appendChild(el('p', 'rf-alert rf-alert--danger', 'This movie does not exist, so it cannot be reviewed.'));
        return;
    }

    const card = el('div', 'rf-card');
    container.appendChild(card);

    // A Pending or Approved review exists -> show its status first; editing is a button.
    if (review && review.status !== STATUS.REJECTED && !forceForm) {
        card.appendChild(el('h3', 'rf-title', 'Your review'));
        drawStatusPanel(card, review, container, options);
        return;
    }

    card.appendChild(el('h3', 'rf-title', review
        ? (review.status === STATUS.REJECTED ? 'Revise & resubmit your review' : 'Edit your review')
        : 'Write a review'));

    // A Rejected review: show the moderator's note above the form.
    if (review && review.status === STATUS.REJECTED) {
        const note = el('div', 'rf-alert rf-alert--danger');
        note.appendChild(el('strong', '', 'Rejected by moderator'));
        note.appendChild(document.createTextNode(review.rejectionMessage));
        card.appendChild(note);
    }

    card.appendChild(buildForm(container, options, review, movieId));
}

// "Your review is Pending / Approved" box with an Edit button.
function drawStatusPanel(card, review, container, options) {
    const row = el('div', 'rf-status-row');
    row.appendChild(makeBadge(review.status));
    row.appendChild(el('span', 'rf-status-text', review.status === STATUS.APPROVED
        ? 'Published: everyone can see it on this page.'
        : 'Waiting for an administrator to moderate it.'));
    card.appendChild(row);
    card.appendChild(el('p', 'rf-status-rating', 'Your rating: ' + review.rating + ' / 5'));
    card.appendChild(el('p', 'rf-status-comment', review.comment));

    const editButton = el('button', 'rf-btn rf-btn--secondary', 'Edit my review');
    editButton.type = 'button';
    editButton.addEventListener('click', () => draw(container, options, true));
    card.appendChild(editButton);
}

// ---------------------------------------------------------------------------
// The form itself
// ---------------------------------------------------------------------------
function buildForm(container, options, review, movieId) {
    const form = el('form', 'rf-form');

    // --- Movie (only on the Submit Review page) ---
    let movieSelect = null;
    if (options.allowMovieSelect) {
        movieSelect = el('select', 'rf-control');
        movieSelect.id = 'rf-movie';
        movieSelect.name = 'movieId';
        movieSelect.required = true;
        const placeholder = el('option', '', 'Select the movie you watched…');
        placeholder.value = '';
        movieSelect.appendChild(placeholder);
        storage.getAll('movies').forEach((movie) => {
            const option = el('option', '', movie.title + ' (' + movie.releaseYear + ')');
            option.value = String(movie.id);
            movieSelect.appendChild(option);
        });
        if (movieId) movieSelect.value = String(movieId);
        if (review) movieSelect.disabled = true; // the movie of an existing review can't change
        form.appendChild(field('Movie', movieSelect, true));
    }

    // --- Rating: a required select 1-5 ---
    const ratingSelect = el('select', 'rf-control');
    ratingSelect.id = 'rf-rating';
    ratingSelect.name = 'rating';
    ratingSelect.required = true;
    const emptyRating = el('option', '', 'Choose a rating…');
    emptyRating.value = '';
    ratingSelect.appendChild(emptyRating);
    for (let stars = RULES.ratingMax; stars >= RULES.ratingMin; stars--) {
        const option = el('option', '', '★'.repeat(stars) + '  ' + stars + ' – ' + RATING_LABELS[stars - 1]);
        option.value = String(stars);
        ratingSelect.appendChild(option);
    }
    if (review) ratingSelect.value = String(review.rating);
    form.appendChild(field('Your rating', ratingSelect, true));

    // --- Comment: required, 10 to 500 characters ---
    const commentBox = el('textarea', 'rf-control');
    commentBox.id = 'rf-comment';
    commentBox.name = 'comment';
    commentBox.rows = 6;
    commentBox.required = true;
    commentBox.minLength = RULES.commentMin;
    commentBox.maxLength = RULES.commentMax;
    commentBox.placeholder = 'What worked? What didn’t? Talk about the direction, the performances and the story…';
    if (review) commentBox.value = review.comment;
    const counter = el('span', 'rf-hint');
    function updateCounter() {
        counter.textContent = commentBox.value.length + ' / ' + RULES.commentMax +
            ' characters (minimum ' + RULES.commentMin + ').';
    }
    commentBox.addEventListener('input', updateCounter);
    updateCounter();
    form.appendChild(field('Your review', commentBox, true, counter));

    // --- Message area + buttons ---
    const message = el('div');
    message.hidden = true;
    message.setAttribute('role', 'alert');
    form.appendChild(message);

    const actions = el('div', 'rf-actions');
    const submitLabel = review
        ? (review.status === STATUS.REJECTED ? 'Resubmit review' : 'Save changes')
        : 'Submit review';
    const submitButton = el('button', 'rf-btn rf-btn--primary', submitLabel);
    submitButton.type = 'submit';
    actions.appendChild(submitButton);
    if (review && review.status !== STATUS.REJECTED) {
        const cancelButton = el('button', 'rf-btn rf-btn--secondary', 'Cancel');
        cancelButton.type = 'button';
        cancelButton.addEventListener('click', () => draw(container, options));
        actions.appendChild(cancelButton);
    }
    form.appendChild(actions);

    // --- Submit ---
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return; // shows the browser's HTML5 messages

        const chosenMovie = movieSelect ? movieSelect.value : movieId;
        // reviews.js does the real checks again (role, ownership, duplicates, lengths).
        const result = review
            ? updateReview(review.id, { rating: ratingSelect.value, comment: commentBox.value })
            : submitReview(chosenMovie, ratingSelect.value, commentBox.value);

        if (!result.ok) {
            showNotice(message, result.message, 'danger');
            return;
        }
        if (options.onSaved) {
            options.onSaved(result);
        } else {
            draw(container, options);
            const newMessage = el('div', 'rf-alert rf-alert--success', result.message);
            container.insertBefore(newMessage, container.firstChild);
        }
    });

    return form;
}

// Label + control + optional hint, wrapped in one block.
function field(labelText, control, required, hint) {
    const wrapper = el('div', 'rf-field');
    const label = el('label', 'rf-label', labelText);
    label.setAttribute('for', control.id);
    if (required) label.appendChild(el('span', 'rf-required', ' *'));
    wrapper.appendChild(label);
    wrapper.appendChild(control);
    if (hint) wrapper.appendChild(hint);
    return wrapper;
}
