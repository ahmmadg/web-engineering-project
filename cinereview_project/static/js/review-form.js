/* CineReview Phase 3 — review form helper (Member 3): live comment character counter.
   Purely cosmetic; the Django ReviewForm validates everything on the server. */
(function () {
    const counter = document.getElementById('comment-counter');
    const comment = document.getElementById('review-comment');
    if (!counter || !comment) return;

    const min = Number(counter.dataset.min);
    const max = Number(counter.dataset.max);

    function update() {
        const length = comment.value.trim().length;
        counter.textContent = `${length} / ${max}`;
        counter.style.color = length >= min && length <= max ? '' : '#ff8a8a';
    }

    comment.addEventListener('input', update);
    update();
})();
