/* CineReview Phase 3 — My Reviews page (Member 3).
   Confirms "Delete" with the shared <dialog> (dialog.js) and then submits the
   normal POST form; the Django view checks that the review belongs to the user. */
import { confirmDialog } from './dialog.js';

document.querySelectorAll('.js-delete-review-form').forEach((form) => {
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const title = form.dataset.movieTitle || 'this movie';
        confirmDialog({
            title: 'Delete this review?',
            message: `Your review of "${title}" will be deleted permanently.`,
            confirmLabel: 'Delete Review',
            onConfirm: () => form.submit(),
        });
    });
});
