(function (root) {
    'use strict';

    function isValidMovieId(movieId) {
        if (typeof movieId === 'number') {
            return Number.isSafeInteger(movieId) && movieId > 0;
        }
        if (typeof movieId === 'string') {
            var trimmed = movieId.trim();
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
    function getAverageRating(movieId) {
        if (!root.movieReviewStorage || typeof root.movieReviewStorage.getAll !== 'function') {
            throw new Error('Load the movieReviewStorage module before using ratings.');
        }

        if (!isValidMovieId(movieId)) {
            return null;
        }

        var targetId = Number(movieId);
        var reviews = root.movieReviewStorage.getAll('reviews');
        var sum = 0;
        var count = 0;

        for (var i = 0; i < reviews.length; i += 1) {
            var review = reviews[i];
            if (!review || Number(review.movieId) !== targetId) {
                continue;
            }
            if (!isApprovedStatus(review.status)) {
                continue;
            }

            var rating = Number(review.rating);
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

    root.getAverageRating = getAverageRating;
    root.movieReviewRatings = {
        getAverageRating: getAverageRating
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            getAverageRating: getAverageRating
        };
    }
}(typeof globalThis !== 'undefined' ? globalThis : this));
