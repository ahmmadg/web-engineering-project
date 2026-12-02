(function (root) {
    'use strict';

    if (!root.movieReviewSessions ||
        typeof root.movieReviewSessions.requireRole !== 'function') {
        throw new Error('Load the movieReviewSessions module before movie-detail.');
    }

    if (!root.movieReviewSessions.requireRole(['user'])) {
        return;
    }

    var SVG_NS = 'http://www.w3.org/2000/svg';

    var GENRE_STYLES = {
        action: { tagClass: 'genre-action', start: '#141c2b', end: '#05070a', accent: '#e58d47' },
        'sci-fi': { tagClass: 'genre-scifi', start: '#081426', end: '#060d17', accent: '#38bdf8' },
        drama: { tagClass: 'genre-drama', start: '#1f1218', end: '#090608', accent: '#f472b6' },
        crime: { tagClass: 'genre-crime', start: '#221512', end: '#090505', accent: '#ef4444' },
        animation: { tagClass: 'genre-animation', start: '#13241c', end: '#050c08', accent: '#34d399' },
        thriller: { tagClass: 'genre-thriller', start: '#181426', end: '#06050b', accent: '#a78bfa' },
        adventure: { tagClass: 'genre-adventure', start: '#1e1b0f', end: '#080703', accent: '#fbbf24' },
        fantasy: { tagClass: 'genre-fantasy', start: '#16142b', end: '#05040d', accent: '#818cf8' }
    };

    function getGenreStyle(genre) {
        var key = typeof genre === 'string' ? genre.trim().toLowerCase() : '';
        return GENRE_STYLES[key] || {
            tagClass: 'genre-drama',
            start: '#1a1f29',
            end: '#080a0f',
            accent: '#e58d47'
        };
    }

    function splitGenres(genreValue) {
        if (typeof genreValue !== 'string') {
            return [];
        }
        return genreValue
            .split(',')
            .map(function (item) { return item.trim(); })
            .filter(Boolean);
    }

    function parseMovieIdFromUrl() {
        var params = new URLSearchParams(root.location.search);
        var raw = params.get('id');
        if (!raw) {
            return null;
        }
        var trimmed = raw.trim();
        if (!/^\d+$/.test(trimmed)) {
            return null;
        }
        var id = Number(trimmed);
        return Number.isSafeInteger(id) && id > 0 ? id : null;
    }

    function getApprovedReviewsForMovie(movieId) {
        if (root.movieReviewReviews && typeof root.movieReviewReviews.getApprovedReviews === 'function') {
            return root.movieReviewReviews.getApprovedReviews(movieId);
        }
        if (typeof root.getApprovedReviews === 'function') {
            return root.getApprovedReviews(movieId);
        }

        return root.movieReviewStorage.find('reviews', function (review) {
            return review &&
                Number(review.movieId) === movieId &&
                typeof review.status === 'string' &&
                review.status.trim().toLowerCase() === 'approved';
        });
    }

    function formatStars(rating) {
        var rounded = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)));
        var filled = '';
        var empty = '';
        for (var i = 0; i < 5; i += 1) {
            if (i < rounded) {
                filled += '★';
            } else {
                empty += '☆';
            }
        }
        return filled + empty;
    }

    function safeFormatDate(value) {
        if (!value) {
            return 'Unknown date';
        }
        if (root.movieReviewUtils && typeof root.movieReviewUtils.formatDate === 'function') {
            try {
                return root.movieReviewUtils.formatDate(value);
            } catch (error) {
                return String(value);
            }
        }
        return String(value);
    }

    function createDetailPosterSvg(movie) {
        var genres = splitGenres(movie.genre);
        var style = getGenreStyle(genres[0] || '');
        var doc = root.document;

        var svg = doc.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 340 510');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', (movie.title || 'Movie') + ' Poster');

        var defs = doc.createElementNS(SVG_NS, 'defs');
        var grad = doc.createElementNS(SVG_NS, 'linearGradient');
        grad.setAttribute('id', 'detail-poster-bg');
        grad.setAttribute('x1', '0%');
        grad.setAttribute('y1', '0%');
        grad.setAttribute('x2', '100%');
        grad.setAttribute('y2', '100%');

        var stop1 = doc.createElementNS(SVG_NS, 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', style.start);
        var stop2 = doc.createElementNS(SVG_NS, 'stop');
        stop2.setAttribute('offset', '100%');
        stop2.setAttribute('stop-color', style.end);
        grad.appendChild(stop1);
        grad.appendChild(stop2);
        defs.appendChild(grad);
        svg.appendChild(defs);

        var bg = doc.createElementNS(SVG_NS, 'rect');
        bg.setAttribute('width', '340');
        bg.setAttribute('height', '510');
        bg.setAttribute('fill', 'url(#detail-poster-bg)');
        svg.appendChild(bg);

        var ring = doc.createElementNS(SVG_NS, 'circle');
        ring.setAttribute('cx', '170');
        ring.setAttribute('cy', '220');
        ring.setAttribute('r', '92');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', style.accent);
        ring.setAttribute('stroke-width', '2.5');
        ring.setAttribute('opacity', '0.5');
        svg.appendChild(ring);

        var inner = doc.createElementNS(SVG_NS, 'circle');
        inner.setAttribute('cx', '170');
        inner.setAttribute('cy', '220');
        inner.setAttribute('r', '56');
        inner.setAttribute('fill', style.accent);
        inner.setAttribute('opacity', '0.18');
        svg.appendChild(inner);

        var monogram = doc.createElementNS(SVG_NS, 'text');
        monogram.setAttribute('x', '170');
        monogram.setAttribute('y', '234');
        monogram.setAttribute('text-anchor', 'middle');
        monogram.setAttribute('fill', style.accent);
        monogram.setAttribute('font-size', '42');
        monogram.setAttribute('font-weight', '800');
        monogram.textContent = (movie.title || '?').trim().charAt(0).toUpperCase();
        svg.appendChild(monogram);

        var dirText = doc.createElementNS(SVG_NS, 'text');
        dirText.setAttribute('x', '170');
        dirText.setAttribute('y', '78');
        dirText.setAttribute('text-anchor', 'middle');
        dirText.setAttribute('fill', '#94a3b8');
        dirText.setAttribute('font-size', '12');
        dirText.setAttribute('letter-spacing', '3');
        dirText.textContent = String(movie.director || '').toUpperCase().slice(0, 28);
        svg.appendChild(dirText);

        var titleText = doc.createElementNS(SVG_NS, 'text');
        titleText.setAttribute('x', '170');
        titleText.setAttribute('y', '448');
        titleText.setAttribute('text-anchor', 'middle');
        titleText.setAttribute('fill', '#ffffff');
        titleText.setAttribute('font-size', '21');
        titleText.setAttribute('font-weight', '800');
        titleText.setAttribute('letter-spacing', '2');
        var rawTitle = String(movie.title || 'Untitled');
        titleText.textContent = (rawTitle.length > 22 ? rawTitle.slice(0, 21) + '…' : rawTitle).toUpperCase();
        svg.appendChild(titleText);

        var yearText = doc.createElementNS(SVG_NS, 'text');
        yearText.setAttribute('x', '170');
        yearText.setAttribute('y', '476');
        yearText.setAttribute('text-anchor', 'middle');
        yearText.setAttribute('fill', style.accent);
        yearText.setAttribute('font-size', '12');
        yearText.setAttribute('font-weight', '700');
        yearText.setAttribute('letter-spacing', '3');
        yearText.textContent = String(movie.releaseYear || '') + (genres[0] ? ' • ' + genres[0].toUpperCase() : '');
        svg.appendChild(yearText);

        return svg;
    }

    function createReviewCard(review) {
        var doc = root.document;
        var reviewer = review.userId !== undefined && review.userId !== null
            ? root.movieReviewStorage.getById('users', review.userId)
            : null;
        var reviewerName = reviewer && reviewer.username
            ? reviewer.username
            : 'User #' + String(review.userId || '?');
        var initials = reviewerName.slice(0, 2).toUpperCase();
        var numericRating = Number(review.rating);

        var article = doc.createElement('article');
        article.className = 'review-critique-card';

        var header = doc.createElement('header');
        header.className = 'review-critique-header';

        var meta = doc.createElement('div');
        meta.className = 'reviewer-meta';

        var avatar = doc.createElement('div');
        avatar.className = 'reviewer-avatar';
        avatar.textContent = initials;
        meta.appendChild(avatar);

        var details = doc.createElement('div');
        details.className = 'reviewer-details';
        var nameEl = doc.createElement('p');
        nameEl.className = 'reviewer-name';
        nameEl.textContent = reviewerName;
        var tagEl = doc.createElement('span');
        tagEl.className = 'reviewer-tag';
        tagEl.textContent = 'Verified Community Reviewer';
        details.appendChild(nameEl);
        details.appendChild(tagEl);
        meta.appendChild(details);
        header.appendChild(meta);

        var scoreWrap = doc.createElement('div');
        scoreWrap.className = 'review-date-score';
        var starsEl = doc.createElement('div');
        starsEl.className = 'review-rating-stars';
        starsEl.textContent = formatStars(numericRating) + ' ' +
            (Number.isFinite(numericRating) ? numericRating.toFixed(1) + ' / 5.0' : '');
        var timeEl = doc.createElement('time');
        timeEl.className = 'review-timestamp';
        if (review.reviewDate) {
            timeEl.setAttribute('datetime', String(review.reviewDate));
        }
        timeEl.textContent = safeFormatDate(review.reviewDate);
        scoreWrap.appendChild(starsEl);
        scoreWrap.appendChild(timeEl);
        header.appendChild(scoreWrap);

        article.appendChild(header);

        var body = doc.createElement('p');
        body.className = 'review-body-text';
        body.textContent = review.comment || '';
        article.appendChild(body);

        var footer = doc.createElement('footer');
        footer.className = 'review-footer-bar';
        var statusSpan = doc.createElement('span');
        statusSpan.textContent = 'Status: Approved';
        footer.appendChild(statusSpan);
        article.appendChild(footer);

        return article;
    }

    function renderRatingBreakdown(container, approvedReviews) {
        var doc = root.document;
        container.innerHTML = '';
        var total = approvedReviews.length;

        [5, 4, 3, 2, 1].forEach(function (star) {
            var count = approvedReviews.filter(function (review) {
                return Math.round(Number(review.rating)) === star;
            }).length;
            var percent = total > 0 ? Math.round((count / total) * 100) : 0;

            var row = doc.createElement('div');
            row.className = 'meter-row';

            var label = doc.createElement('span');
            label.style.width = '50px';
            label.textContent = star === 1 ? '1 Star' : String(star) + ' Stars';
            row.appendChild(label);

            var track = doc.createElement('div');
            track.className = 'meter-track';
            var fill = doc.createElement('div');
            fill.className = 'meter-fill';
            fill.style.width = String(percent) + '%';
            track.appendChild(fill);
            row.appendChild(track);

            var pctLabel = doc.createElement('span');
            pctLabel.style.width = '44px';
            pctLabel.style.textAlign = 'right';
            pctLabel.textContent = String(percent) + '%';
            row.appendChild(pctLabel);

            container.appendChild(row);
        });
    }

    function showErrorState(title, message) {
        var doc = root.document;
        var content = doc.getElementById('movie-detail-content');
        var errorCard = doc.getElementById('movie-detail-error');
        var errorTitle = doc.getElementById('movie-error-title');
        var errorMessage = doc.getElementById('movie-error-message');
        var breadcrumbCurrent = doc.getElementById('breadcrumb-movie-title');

        doc.title = 'Movie Not Found | CineReview';
        if (breadcrumbCurrent) breadcrumbCurrent.textContent = 'Movie Not Found';
        if (content) content.hidden = true;
        if (errorCard) errorCard.hidden = false;
        if (errorTitle) errorTitle.textContent = title;
        if (errorMessage) errorMessage.textContent = message;
    }

    function init() {
        if (!root.movieReviewStorage || typeof root.movieReviewStorage.getById !== 'function') {
            throw new Error('Load the movieReviewStorage module before movie-detail.');
        }
        if (typeof root.getAverageRating !== 'function') {
            throw new Error('Load the ratings module before movie-detail.');
        }

        var doc = root.document;
        var movieId = parseMovieIdFromUrl();
        if (movieId === null) {
            showErrorState(
                'Invalid or Missing Movie ID',
                'Please select a movie from the catalog to view its details and community reviews.'
            );
            return;
        }

        var movie = root.movieReviewStorage.getById('movies', movieId);
        if (!movie) {
            showErrorState(
                'Movie Not Found',
                'No movie exists in the catalog with ID #' + String(movieId) + '.'
            );
            return;
        }

        var content = doc.getElementById('movie-detail-content');
        var errorCard = doc.getElementById('movie-detail-error');
        if (content) content.hidden = false;
        if (errorCard) errorCard.hidden = true;

        var titleText = movie.title || 'Untitled';
        doc.title = titleText + (movie.releaseYear ? ' (' + String(movie.releaseYear) + ')' : '') + ' | CineReview';

        var breadcrumbTitle = doc.getElementById('breadcrumb-movie-title');
        if (breadcrumbTitle) {
            breadcrumbTitle.textContent = titleText + (movie.releaseYear ? ' (' + String(movie.releaseYear) + ')' : '');
        }

        var posterCard = doc.getElementById('detail-poster-card');
        if (posterCard) {
            posterCard.innerHTML = '';
            posterCard.appendChild(createDetailPosterSvg(movie));
        }

        var genreTagsEl = doc.getElementById('detail-genre-tags');
        if (genreTagsEl) {
            genreTagsEl.innerHTML = '';
            splitGenres(movie.genre).forEach(function (genreName) {
                var tag = doc.createElement('span');
                tag.className = 'genre-tag ' + getGenreStyle(genreName).tagClass;
                tag.textContent = genreName;
                genreTagsEl.appendChild(tag);
            });
        }

        var creator = movie.createdBy !== undefined && movie.createdBy !== null
            ? root.movieReviewStorage.getById('users', movie.createdBy)
            : null;
        var creatorDisplay = creator && creator.username
            ? creator.username + ' (ID #' + String(movie.createdBy) + ')'
            : (movie.createdBy !== undefined && movie.createdBy !== null
                ? 'Admin #' + String(movie.createdBy)
                : 'System');

        var utils = root.movieReviewUtils;
        var setText = utils && typeof utils.setText === 'function'
            ? utils.setText
            : function (el, val) { if (el) el.textContent = val; };

        setText(doc.getElementById('detail-title'), titleText);
        setText(doc.getElementById('detail-year'), String(movie.releaseYear || 'N/A'));
        setText(doc.getElementById('detail-director'), movie.director || 'Unknown');
        setText(doc.getElementById('detail-genre-meta'), movie.genre || 'Uncategorized');
        setText(doc.getElementById('detail-description'), movie.description || 'No synopsis available.');

        setText(doc.getElementById('spec-id'), '#' + String(movie.id));
        setText(doc.getElementById('spec-title'), titleText);
        setText(doc.getElementById('spec-genre'), movie.genre || 'Uncategorized');
        setText(doc.getElementById('spec-year'), String(movie.releaseYear || 'N/A'));
        setText(doc.getElementById('spec-director'), movie.director || 'Unknown');
        setText(doc.getElementById('spec-created-by'), creatorDisplay);

        var mountEl = doc.getElementById('review-form-mount');
        if (mountEl) {
            mountEl.setAttribute('data-movie-id', String(movie.id));
        }

        var approvedReviews = getApprovedReviewsForMovie(movie.id);
        var avgRating = root.getAverageRating(movie.id);

        var avgNumberEl = doc.getElementById('detail-avg-number');
        var starsRowEl = doc.getElementById('detail-stars-row');
        var votesCountEl = doc.getElementById('detail-votes-count');

        if (avgNumberEl) {
            avgNumberEl.innerHTML = '';
            if (avgRating === null) {
                avgNumberEl.textContent = 'No ratings yet';
            } else {
                avgNumberEl.appendChild(doc.createTextNode(avgRating.toFixed(1)));
                var scaleSpan = doc.createElement('span');
                scaleSpan.textContent = ' / 5.0';
                avgNumberEl.appendChild(scaleSpan);
            }
        }

        if (starsRowEl) {
            starsRowEl.textContent = avgRating === null ? '☆☆☆☆☆' : formatStars(avgRating);
        }

        if (votesCountEl) {
            votesCountEl.textContent = 'Based on ' + String(approvedReviews.length) +
                (approvedReviews.length === 1 ? ' approved review' : ' approved reviews');
        }

        var metersEl = doc.getElementById('rating-meters-wrapper');
        if (metersEl) {
            renderRatingBreakdown(metersEl, approvedReviews);
        }

        var reviewsSubtitle = doc.getElementById('reviews-subtitle');
        if (reviewsSubtitle) {
            reviewsSubtitle.textContent = 'Displaying approved community reviews for ' + titleText;
        }

        var reviewsListEl = doc.getElementById('approved-reviews-list');
        var reviewsEmptyEl = doc.getElementById('reviews-empty-state');
        if (reviewsListEl) {
            reviewsListEl.innerHTML = '';
            if (approvedReviews.length === 0) {
                if (reviewsEmptyEl) {
                    reviewsEmptyEl.hidden = false;
                }
            } else {
                if (reviewsEmptyEl) {
                    reviewsEmptyEl.hidden = true;
                }
                approvedReviews.forEach(function (review) {
                    reviewsListEl.appendChild(createReviewCard(review));
                });
            }
        }
    }

    if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this));
