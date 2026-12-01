/*
 * reviews.js  --  MEMBER 3: all review business logic.
 *
 * Every rule is enforced INSIDE these functions (login, role, ownership,
 * status, validation). Hiding a button in the page is only a convenience:
 * if someone calls a function from the browser console, the checks still run.
 *
 * Every function that changes data returns a small result object:
 *     { ok: true,  message: '...', review: {...} }   -> it worked
 *     { ok: false, message: '...' }                  -> it was refused (message says why)
 * so the pages only have to show `message`.
 *
 * Review record (table 'reviews'):
 *     id, userId, movieId, rating, comment, reviewDate, status, rejectionMessage
 *     status is 'Pending' | 'Approved' | 'Rejected'
 *
 * Roles (as returned by sessions.js): 'user' writes reviews, 'admin' moderates
 *        them, 'super_admin' moderates AND can delete any review.
 *
 * Uses from the other members:
 *   storage.js  (Member 1)  storage.getAll / getById / insert / update / remove / find
 *   sessions.js (Member 1)  getCurrentUser, normalizeRole
 *   utils.js    (Member 1)  today
 * (Member 4's deleteMovie and manage-admins already delete a movie's / admin's
 *  reviews themselves, so this file has no cascade-delete functions.)
 */
import storage from './storage.js';
import { getCurrentUser, normalizeRole } from './sessions.js';
import { today } from './utils.js';

// ---------------------------------------------------------------------------
// Constants (the pages import these too, so the numbers live in ONE place)
// ---------------------------------------------------------------------------
export const STATUS = {
    PENDING: 'Pending',
    APPROVED: 'Approved',
    REJECTED: 'Rejected',
};

export const RULES = {
    ratingMin: 1,
    ratingMax: 5,
    commentMin: 10,
    commentMax: 500,
    rejectionMax: 300,
};

// ---------------------------------------------------------------------------
// Small private helpers
// ---------------------------------------------------------------------------
function ok(message, review) {
    return { ok: true, message, review };
}

function fail(message) {
    return { ok: false, message };
}

// Checks that someone is logged in AND has one of the allowed roles.
// sessions.getCurrentUser() only gives { userId, role } read from sessionStorage,
// and a user could edit sessionStorage in the browser's dev tools. So the role is
// verified against the stored account before it is trusted.
// Returns { user } (with id + role) when allowed, or { error } with a message.
function checkRole(allowedRoles) {
    const session = getCurrentUser();
    if (!session) return { error: 'You must be logged in to do this.' };

    const account = storage.getById('users', Number(session.userId));
    if (!account || normalizeRole(account.role) !== session.role) {
        return { error: 'Your session is not valid any more. Please log in again.' };
    }
    if (!allowedRoles.includes(session.role)) {
        return { error: 'Your account is not allowed to do this.' };
    }
    return { user: { id: account.id, role: session.role } };
}

// Rating must be a whole number from 1 to 5. Returns { value } or { error }.
function checkRating(rating) {
    const isNumberLike = typeof rating === 'number' || typeof rating === 'string';
    const value = isNumberLike && String(rating).trim() !== '' ? Number(rating) : NaN;
    if (!Number.isInteger(value) || value < RULES.ratingMin || value > RULES.ratingMax) {
        return { error: 'Rating must be a whole number from ' + RULES.ratingMin + ' to ' + RULES.ratingMax + '.' };
    }
    return { value };
}

// Comment is required, 10 to 500 characters (spaces at both ends don't count).
function checkComment(comment) {
    const text = typeof comment === 'string' ? comment.trim() : '';
    if (text.length < RULES.commentMin || text.length > RULES.commentMax) {
        return { error: 'Comment must be between ' + RULES.commentMin + ' and ' + RULES.commentMax + ' characters.' };
    }
    return { value: text };
}

// Tells other scripts (for example Member 2's Movie Details page) that review
// data changed, so they can redraw the approved reviews / average rating.
function announceChange(movieId) {
    if (typeof document !== 'undefined') {
        document.dispatchEvent(new CustomEvent('reviewsChanged', { detail: { movieId } }));
    }
}

// Newest first (higher id = created later).
function newestFirst(a, b) {
    return b.id - a.id;
}

// A rejected review that is edited goes back to Pending with its old message cleared.
function resubmit(review, rating, comment) {
    const saved = storage.update('reviews', review.id, {
        rating,
        comment,
        reviewDate: today(),
        status: STATUS.PENDING,
        rejectionMessage: '',
    });
    announceChange(review.movieId);
    return ok('Your review was resubmitted and is waiting for moderation.', saved);
}

// ---------------------------------------------------------------------------
// Functions for normal users
// ---------------------------------------------------------------------------

/**
 * submitReview(movieId, rating, comment)
 * A logged-in USER writes a review. It is saved as Pending.
 * One review per movie: a second review is refused, UNLESS the first one was
 * Rejected. In that case the rejected review is replaced by the new text and
 * goes back to Pending (so a user never ends up with two reviews of a movie).
 */
export function submitReview(movieId, rating, comment) {
    const { user, error } = checkRole(['user']);
    if (error) return fail(error);

    const movie = storage.getById('movies', Number(movieId));
    if (!movie) return fail('This movie does not exist.');

    const ratingCheck = checkRating(rating);
    if (ratingCheck.error) return fail(ratingCheck.error);
    const commentCheck = checkComment(comment);
    if (commentCheck.error) return fail(commentCheck.error);

    const earlier = storage.find('reviews', (r) => r.userId === user.id && r.movieId === movie.id);

    // Already has a Pending or Approved review -> not allowed to write another.
    if (earlier.some((r) => r.status !== STATUS.REJECTED)) {
        return fail('You have already reviewed this movie. You can edit your review from My Reviews.');
    }
    // Only a Rejected review exists -> this counts as the resubmission.
    if (earlier.length > 0) {
        return resubmit(earlier[0], ratingCheck.value, commentCheck.value);
    }

    const saved = storage.insert('reviews', {
        userId: user.id,
        movieId: movie.id,
        rating: ratingCheck.value,
        comment: commentCheck.value,
        reviewDate: today(),
        status: STATUS.PENDING,
        rejectionMessage: '',
    });
    announceChange(movie.id);
    return ok('Your review was submitted and is waiting for moderation.', saved);
}

/**
 * updateReview(id, changes)
 * A USER edits THEIR OWN review. `changes` may contain `rating` and/or `comment`
 * (anything else is ignored, so status/userId can't be changed this way).
 *
 * Any real edit sends the review back to Pending, so an approved review can't be
 * rewritten without a moderator seeing the new text. For a Rejected review this
 * is the "edit and resubmit" rule: Pending again and the old message is cleared.
 */
export function updateReview(id, changes) {
    const { user, error } = checkRole(['user']);
    if (error) return fail(error);

    const review = storage.getById('reviews', Number(id));
    if (!review) return fail('This review does not exist.');
    if (review.userId !== user.id) return fail('You can only edit your own reviews.');

    const newChanges = changes || {};
    let rating = review.rating;
    let comment = review.comment;

    if (newChanges.rating !== undefined) {
        const check = checkRating(newChanges.rating);
        if (check.error) return fail(check.error);
        rating = check.value;
    }
    if (newChanges.comment !== undefined) {
        const check = checkComment(newChanges.comment);
        if (check.error) return fail(check.error);
        comment = check.value;
    }

    const wasRejected = review.status === STATUS.REJECTED;
    const nothingChanged = rating === review.rating && comment === review.comment;

    // Pending/Approved review with identical content: leave it exactly as it is.
    if (nothingChanged && !wasRejected) {
        return ok('Nothing was changed.', review);
    }
    if (wasRejected) {
        return resubmit(review, rating, comment);
    }

    const saved = storage.update('reviews', review.id, {
        rating,
        comment,
        reviewDate: today(),
        status: STATUS.PENDING,
        rejectionMessage: '',
    });
    announceChange(review.movieId);
    return ok('Your review was updated and is waiting for moderation again.', saved);
}

/**
 * deleteReview(id)
 * A USER can delete only THEIR OWN reviews. A SUPER ADMIN can delete ANY review.
 * A normal admin cannot delete reviews (they can only approve or reject).
 */
export function deleteReview(id) {
    const { user, error } = checkRole(['user', 'super_admin']);
    if (error) return fail(error);

    const review = storage.getById('reviews', Number(id));
    if (!review) return fail('This review does not exist.');

    if (user.role === 'user' && review.userId !== user.id) {
        return fail('You can only delete your own reviews.');
    }

    storage.remove('reviews', review.id);
    announceChange(review.movieId);
    return ok('The review was deleted.');
}

// ---------------------------------------------------------------------------
// Moderation functions (admin and super admin)
// ---------------------------------------------------------------------------

// Shared checks for approve + reject: right role, review exists, review is Pending.
function checkCanModerate(id) {
    const { error } = checkRole(['admin', 'super_admin']);
    if (error) return { error };

    const review = storage.getById('reviews', Number(id));
    if (!review) return { error: 'This review does not exist.' };
    if (review.status !== STATUS.PENDING) {
        return { error: 'Only Pending reviews can be accepted or rejected.' };
    }
    return { review };
}

/** approveReview(id) -- Pending -> Approved. */
export function approveReview(id) {
    const { review, error } = checkCanModerate(id);
    if (error) return fail(error);

    const saved = storage.update('reviews', review.id, { status: STATUS.APPROVED, rejectionMessage: '' });
    announceChange(review.movieId);
    return ok('The review was approved and is now public.', saved);
}

/** rejectReview(id, message) -- Pending -> Rejected. A message for the author is required. */
export function rejectReview(id, message) {
    const { review, error } = checkCanModerate(id);
    if (error) return fail(error);

    const text = typeof message === 'string' ? message.trim() : '';
    if (text === '') return fail('A rejection message is required.');
    if (text.length > RULES.rejectionMax) {
        return fail('The rejection message can be at most ' + RULES.rejectionMax + ' characters.');
    }

    const saved = storage.update('reviews', review.id, { status: STATUS.REJECTED, rejectionMessage: text });
    announceChange(review.movieId);
    return ok('The review was rejected and the author will see your message.', saved);
}

// ---------------------------------------------------------------------------
// Reading functions
// ---------------------------------------------------------------------------

/**
 * getApprovedReviews(movieId)
 * The ONLY reviews that may be shown publicly on a movie page.
 * Pending and Rejected reviews are never returned. Newest first.
 * (Member 2's Movie Details page calls this.)
 */
export function getApprovedReviews(movieId) {
    const wanted = Number(movieId);
    return storage.find('reviews', (r) => r.movieId === wanted && r.status === STATUS.APPROVED).sort(newestFirst);
}

/**
 * getMyReviews()
 * The logged-in USER's own reviews (all statuses), newest first.
 * There is no userId parameter on purpose: nobody can ask for someone else's list.
 */
export function getMyReviews() {
    const { user, error } = checkRole(['user']);
    if (error) return [];
    return storage.find('reviews', (r) => r.userId === user.id).sort(newestFirst);
}

/** getMyReviewForMovie(movieId) -- the logged-in user's review of one movie, or null. */
export function getMyReviewForMovie(movieId) {
    const { user, error } = checkRole(['user']);
    if (error) return null;
    const wanted = Number(movieId);
    return storage.find('reviews', (r) => r.userId === user.id && r.movieId === wanted)[0] || null;
}

/**
 * getAllReviews(statusFilter)
 * Admin / super admin only: every review, newest first.
 * Pass 'Pending', 'Approved' or 'Rejected' to filter; leave empty for all.
 */
export function getAllReviews(statusFilter) {
    const { error } = checkRole(['admin', 'super_admin']);
    if (error) return [];
    return storage.getAll('reviews')
        .filter((r) => !statusFilter || r.status === statusFilter)
        .sort(newestFirst);
}

/** countReviewsByStatus() -- { total, Pending, Approved, Rejected } (admin / super admin only). */
export function countReviewsByStatus() {
    const counts = { total: 0, Pending: 0, Approved: 0, Rejected: 0 };
    const { error } = checkRole(['admin', 'super_admin']);
    if (error) return counts;
    storage.getAll('reviews').forEach((r) => {
        counts.total += 1;
        if (counts[r.status] !== undefined) counts[r.status] += 1;
    });
    return counts;
}
