/**
 * AJAX #2: Live Movie Search & Filter (Member 2: Mostafa Raafat)
 * Plain fetch() only — updates #movies-grid and #results-count without page reload.
 */
(function () {
    'use strict';

    const form = document.getElementById('movie-search-form');
    const grid = document.getElementById('movies-grid');
    const countLabel = document.getElementById('results-count');
    const emptyState = document.getElementById('movies-empty-state');
    const errorBanner = document.getElementById('search-error-banner');
    const clearBtn = document.getElementById('clear-filters-btn');
    const emptyClearBtn = document.getElementById('empty-clear-btn');

    if (!form || !grid || !countLabel) {
        return;
    }

    const apiUrl = form.getAttribute('data-api-url');
    let debounceTimer = null;

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text == null ? '' : String(text);
        return div.innerHTML;
    }

    function showError(message) {
        if (!errorBanner) return;
        errorBanner.textContent = message;
        errorBanner.hidden = false;
    }

    function hideError() {
        if (!errorBanner) return;
        errorBanner.textContent = '';
        errorBanner.hidden = true;
    }

    function renderMovies(movies, count) {
        countLabel.innerHTML =
            'Showing <strong>' + count + '</strong> movie' + (count === 1 ? '' : 's');

        if (!movies.length) {
            grid.innerHTML = '';
            if (emptyState) emptyState.hidden = false;
            return;
        }

        if (emptyState) emptyState.hidden = true;

        grid.innerHTML = movies
            .map(function (movie) {
                const hasRating = movie.avg_rating !== null && movie.avg_rating !== undefined;
                const starIcon = hasRating ? '★' : '☆';
                const ratingText = hasRating
                    ? Number(movie.avg_rating).toFixed(1) + ' / 5.0'
                    : 'No ratings yet';
                const tallyText =
                    movie.review_count === 1
                        ? '1 review'
                        : movie.review_count + ' reviews';
                const gradId = 'poster-grad-' + escapeHtml(movie.id);

                return (
                    '<article class="catalog-card">' +
                    '  <div class="card-poster-wrapper">' +
                    '    <span class="poster-badge-id">ID: ' + escapeHtml(movie.id) + '</span>' +
                    '    <span class="poster-badge-year">' + escapeHtml(movie.release_year) + '</span>' +
                    '    <a href="' + escapeHtml(movie.detail_url) + '" aria-label="View ' + escapeHtml(movie.title) + ' details">' +
                    '      <svg viewBox="0 0 300 450" width="100%" height="100%" role="img" aria-label="' + escapeHtml(movie.title) + ' Poster">' +
                    '        <defs>' +
                    '          <linearGradient id="' + gradId + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
                    '            <stop offset="0%" stop-color="#1b263b"/>' +
                    '            <stop offset="100%" stop-color="#0d1321"/>' +
                    '          </linearGradient>' +
                    '        </defs>' +
                    '        <rect width="300" height="450" fill="url(#' + gradId + ')"/>' +
                    '        <circle cx="150" cy="195" r="76" fill="none" stroke="#e58d47" stroke-width="2" opacity="0.45"/>' +
                    '        <circle cx="150" cy="195" r="48" fill="#e58d47" opacity="0.16"/>' +
                    '        <text x="150" y="207" text-anchor="middle" fill="#e58d47" font-size="34" font-weight="800">' + escapeHtml(movie.monogram) + '</text>' +
                    '        <text x="150" y="340" text-anchor="middle" fill="#ffffff" font-size="16" font-weight="600" opacity="0.85">' + escapeHtml(movie.genre) + '</text>' +
                    '      </svg>' +
                    '    </a>' +
                    '  </div>' +
                    '  <div class="card-content">' +
                    '    <h2 class="card-title"><a href="' + escapeHtml(movie.detail_url) + '">' + escapeHtml(movie.title) + '</a></h2>' +
                    '    <p class="card-director">Director: <strong>' + escapeHtml(movie.director) + '</strong></p>' +
                    '    <div class="genre-badges-row"><span class="genre-tag">' + escapeHtml(movie.genre) + '</span></div>' +
                    '    <div class="card-rating-row">' +
                    '      <div class="star-score">' +
                    '        <span class="stars-visual" aria-hidden="true">' + starIcon + '</span>' +
                    '        <span>' + escapeHtml(ratingText) + '</span>' +
                    '      </div>' +
                    '      <span class="review-tally">' + escapeHtml(tallyText) + '</span>' +
                    '    </div>' +
                    '    <a href="' + escapeHtml(movie.detail_url) + '" class="card-action-btn">View Movie &amp; Reviews &rarr;</a>' +
                    '  </div>' +
                    '</article>'
                );
            })
            .join('');
    }

    async function performSearch() {
        const formData = new FormData(form);
        const params = new URLSearchParams();
        for (const [key, value] of formData.entries()) {
            const trimmed = String(value).trim();
            if (trimmed) {
                params.set(key, trimmed);
            }
        }

        const queryString = params.toString();
        const url = queryString ? apiUrl + '?' + queryString : apiUrl;

        try {
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    Accept: 'application/json',
                },
            });
            const data = await response.json();

            if (!response.ok || !data.ok) {
                showError(data.error || 'Failed to search movies.');
                return;
            }

            hideError();
            renderMovies(data.movies, data.count);
        } catch (err) {
            showError('Network error while searching movies. Please try again.');
        }
    }

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        performSearch();
    });

    form.querySelectorAll('input, select').forEach(function (field) {
        const eventName = field.tagName === 'SELECT' ? 'change' : 'input';
        field.addEventListener(eventName, function () {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(performSearch, 250);
        });
    });

    function handleClear(event) {
        event.preventDefault();
        form.reset();
        form.querySelectorAll('input, select').forEach(function (el) {
            el.value = '';
        });
        hideError();
        performSearch();
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', handleClear);
    }
    if (emptyClearBtn) {
        emptyClearBtn.addEventListener('click', handleClear);
    }
})();
