/*
 * movie-review-form.js  --  MEMBER 3: puts the review form on the Movie Details page.
 *
 * Member 2's Movie Details page only needs ONE thing for this to work:
 *     <div id="review-form-mount"></div>
 * somewhere in the page, plus this script tag:
 *     <script type="module" src="../../js/pages/movie-review-form.js"></script>
 *
 * The movie id is read from the address (?id=3, or ?movie_id=3 as in Phase 1).
 * This script does NOT guard the page or draw the movie: that is Member 2's job.
 * It never shows a form to guests or admins (mountReviewForm checks the role).
 */
import { mountReviewForm } from '../review-form.js';

const mount = document.getElementById('review-form-mount');

if (mount) {
    const params = new URLSearchParams(window.location.search);
    mountReviewForm(mount, { movieId: params.get('id') || params.get('movie_id') });
}
