/*
 * submit-review.js  --  MEMBER 3: "Write a Review" page (user only).
 * Page address options:
 *   submit-review.html                  -> pick any movie from the list
 *   submit-review.html?movie_id=3       -> movie 3 is pre-selected
 *   submit-review.html?review_id=7      -> edit / resubmit review 7 (from My Reviews)
 * After a successful save the user is sent to My Reviews.
 */
import { requireRole } from '../sessions.js';
import { mountReviewForm } from '../review-form.js';

const allowed = requireRole(['user']);

if (allowed) {
    const params = new URLSearchParams(window.location.search);
    mountReviewForm(document.getElementById('review-form-mount'), {
        movieId: params.get('movie_id') || params.get('id'),
        reviewId: params.get('review_id'),
        allowMovieSelect: true,
        onSaved: () => {
            window.location.href = 'my-reviews.html';
        },
    });
}
