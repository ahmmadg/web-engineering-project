import storage from './storage.js';

function isValidMovieId(movieId) {
    if (typeof movieId === 'number') {
        return Number.isSafeInteger(movieId) && movieId > 0;
    }
    if (typeof movieId === 'string') {
        const trimmed = movieId.trim();
        return /^\d+$/.test(trimmed) && Number(trimmed) > 0;
    }
    return false;
}

function isApprovedStatus(status) {
    return typeof status === 'string' && status.trim().toLowerCase() === 'approved';
}

/**
 * Calculate the average rating of Approved reviews for a movie.
 * Recalculates directly from storage on every call.
 * Returns null when there are no approved reviews (or movieId is invalid).
 */
export function getAverageRating(movieId) {
    if (!isValidMovieId(movieId)) {
        return null;
    }

    const targetId = Number(movieId);
    const reviews = storage.getAll('reviews');
    let sum = 0;
    let count = 0;

    for (let i = 0; i < reviews.length; i += 1) {
        const review = reviews[i];
        if (!review || Number(review.movieId) !== targetId) {
            continue;
        }
        if (!isApprovedStatus(review.status)) {
            continue;
        }

        const rating = Number(review.rating);
        if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
            continue;
        }

        sum += rating;
        count += 1;
    }

    if (count === 0) {
        return null;
    }

    return sum / count;
}

export default {
    getAverageRating
};
