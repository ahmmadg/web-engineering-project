(function (root) {
    'use strict';

    if (!root.movieReviewSessions ||
        typeof root.movieReviewSessions.requireRole !== 'function') {
        throw new Error('Load the movieReviewSessions module before movies-list.');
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

    function getApprovedCount(movieId) {
        var targetId = Number(movieId);
        return root.movieReviewStorage.find('reviews', function (review) {
            return review &&
                Number(review.movieId) === targetId &&
                typeof review.status === 'string' &&
                review.status.trim().toLowerCase() === 'approved';
        }).length;
    }

    function createPosterSvg(movie) {
        var genres = splitGenres(movie.genre);
        var style = getGenreStyle(genres[0] || '');
        var svg = root.document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 300 450');
        svg.setAttribute('width', '100%');
        svg.setAttribute('height', '100%');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', (movie.title || 'Movie') + ' Poster');

        var defs = root.document.createElementNS(SVG_NS, 'defs');
        var grad = root.document.createElementNS(SVG_NS, 'linearGradient');
        var gradId = 'poster-grad-' + String(movie.id);
        grad.setAttribute('id', gradId);
        grad.setAttribute('x1', '0%');
        grad.setAttribute('y1', '0%');
        grad.setAttribute('x2', '100%');
        grad.setAttribute('y2', '100%');

        var stop1 = root.document.createElementNS(SVG_NS, 'stop');
        stop1.setAttribute('offset', '0%');
        stop1.setAttribute('stop-color', style.start);
        var stop2 = root.document.createElementNS(SVG_NS, 'stop');
        stop2.setAttribute('offset', '100%');
        stop2.setAttribute('stop-color', style.end);
        grad.appendChild(stop1);
        grad.appendChild(stop2);
        defs.appendChild(grad);
        svg.appendChild(defs);

        var bg = root.document.createElementNS(SVG_NS, 'rect');
        bg.setAttribute('width', '300');
        bg.setAttribute('height', '450');
        bg.setAttribute('fill', 'url(#' + gradId + ')');
        svg.appendChild(bg);

        var ring = root.document.createElementNS(SVG_NS, 'circle');
        ring.setAttribute('cx', '150');
        ring.setAttribute('cy', '195');
        ring.setAttribute('r', '76');
        ring.setAttribute('fill', 'none');
        ring.setAttribute('stroke', style.accent);
        ring.setAttribute('stroke-width', '2');
        ring.setAttribute('opacity', '0.45');
        svg.appendChild(ring);

        var innerRing = root.document.createElementNS(SVG_NS, 'circle');
        innerRing.setAttribute('cx', '150');
        innerRing.setAttribute('cy', '195');
        innerRing.setAttribute('r', '48');
        innerRing.setAttribute('fill', style.accent);
        innerRing.setAttribute('opacity', '0.16');
        svg.appendChild(innerRing);

        var reel = root.document.createElementNS(SVG_NS, 'text');
        reel.setAttribute('x', '150');
        reel.setAttribute('y', '207');
        reel.setAttribute('text-anchor', 'middle');
        reel.setAttribute('fill', style.accent);
        reel.setAttribute('font-size', '34');
        reel.setAttribute('font-weight', '800');
        reel.textContent = (movie.title || '?').trim().charAt(0).toUpperCase();
        svg.appendChild(reel);

        var dirText = root.document.createElementNS(SVG_NS, 'text');
        dirText.setAttribute('x', '150');
        dirText.setAttribute('y', '72');
        dirText.setAttribute('text-anchor', 'middle');
        dirText.setAttribute('fill', '#94a3b8');
        dirText.setAttribute('font-size', '11');
        dirText.setAttribute('letter-spacing', '2.5');
        dirText.textContent = String(movie.director || '').toUpperCase().slice(0, 26);
        svg.appendChild(dirText);

        var titleText = root.document.createElementNS(SVG_NS, 'text');
        titleText.setAttribute('x', '150');
        titleText.setAttribute('y', '396');
        titleText.setAttribute('text-anchor', 'middle');
        titleText.setAttribute('fill', '#ffffff');
        titleText.setAttribute('font-size', '18');
        titleText.setAttribute('font-weight', '800');
        titleText.setAttribute('letter-spacing', '1.5');
        var rawTitle = String(movie.title || 'Untitled');
        titleText.textContent = (rawTitle.length > 20 ? rawTitle.slice(0, 19) + '…' : rawTitle).toUpperCase();
        svg.appendChild(titleText);

        var genreText = root.document.createElementNS(SVG_NS, 'text');
        genreText.setAttribute('x', '150');
        genreText.setAttribute('y', '422');
        genreText.setAttribute('text-anchor', 'middle');
        genreText.setAttribute('fill', style.accent);
        genreText.setAttribute('font-size', '10');
        genreText.setAttribute('font-weight', '700');
        genreText.setAttribute('letter-spacing', '3');
        genreText.textContent = (genres.join(' • ') || 'FEATURE FILM').toUpperCase().slice(0, 28);
        svg.appendChild(genreText);

        return svg;
    }

    function createMovieCard(entry) {
        var movie = entry.movie;
        var avgRating = entry.avgRating;
        var approvedCount = entry.approvedCount;
        var doc = root.document;
        var detailHref = 'movie-detail.html?id=' + encodeURIComponent(String(movie.id));

        var card = doc.createElement('article');
        card.className = 'catalog-card';

        var posterWrapper = doc.createElement('div');
        posterWrapper.className = 'card-poster-wrapper';

        var badgeId = doc.createElement('span');
        badgeId.className = 'poster-badge-id';
        badgeId.textContent = 'ID: ' + String(movie.id);
        posterWrapper.appendChild(badgeId);

        var badgeYear = doc.createElement('span');
        badgeYear.className = 'poster-badge-year';
        badgeYear.textContent = String(movie.releaseYear || '');
        posterWrapper.appendChild(badgeYear);

        var posterLink = doc.createElement('a');
        posterLink.href = detailHref;
        posterLink.setAttribute('aria-label', 'View ' + (movie.title || 'movie') + ' details');
        posterLink.appendChild(createPosterSvg(movie));
        posterWrapper.appendChild(posterLink);
        card.appendChild(posterWrapper);

        var content = doc.createElement('div');
        content.className = 'card-content';

        var titleHeading = doc.createElement('h2');
        titleHeading.className = 'card-title';
        var titleLink = doc.createElement('a');
        titleLink.href = detailHref;
        titleLink.textContent = movie.title || 'Untitled';
        titleHeading.appendChild(titleLink);
        content.appendChild(titleHeading);

        var directorP = doc.createElement('p');
        directorP.className = 'card-director';
        directorP.appendChild(doc.createTextNode('Director: '));
        var directorStrong = doc.createElement('strong');
        directorStrong.textContent = movie.director || 'Unknown';
        directorP.appendChild(directorStrong);
        content.appendChild(directorP);

        var genresRow = doc.createElement('div');
        genresRow.className = 'genre-badges-row';
        splitGenres(movie.genre).forEach(function (genreName) {
            var span = doc.createElement('span');
            span.className = 'genre-tag ' + getGenreStyle(genreName).tagClass;
            span.textContent = genreName;
            genresRow.appendChild(span);
        });
        content.appendChild(genresRow);

        var ratingRow = doc.createElement('div');
        ratingRow.className = 'card-rating-row';

        var starScore = doc.createElement('div');
        starScore.className = 'star-score';
        var starIcon = doc.createElement('span');
        starIcon.className = 'stars-visual';
        starIcon.setAttribute('aria-hidden', 'true');
        starIcon.textContent = avgRating === null ? '☆' : '★';
        starScore.appendChild(starIcon);

        var ratingText = doc.createElement('span');
        ratingText.textContent = avgRating === null
            ? 'No ratings yet'
            : avgRating.toFixed(1) + ' / 5.0';
        starScore.appendChild(ratingText);
        ratingRow.appendChild(starScore);

        var tally = doc.createElement('span');
        tally.className = 'review-tally';
        tally.textContent = approvedCount === 1 ? '1 review' : String(approvedCount) + ' reviews';
        ratingRow.appendChild(tally);
        content.appendChild(ratingRow);

        var actionBtn = doc.createElement('a');
        actionBtn.href = detailHref;
        actionBtn.className = 'card-action-btn';
        actionBtn.textContent = 'View Movie & Reviews →';
        content.appendChild(actionBtn);

        card.appendChild(content);
        return card;
    }

    function init() {
        if (!root.movieReviewStorage || typeof root.movieReviewStorage.find !== 'function') {
            throw new Error('Load the movieReviewStorage module before movies-list.');
        }
        if (typeof root.getAverageRating !== 'function') {
            throw new Error('Load the ratings module before movies-list.');
        }

        var doc = root.document;
        var form = doc.getElementById('movies-filter-form');
        var idInput = doc.getElementById('search-id');
        var titleInput = doc.getElementById('search-title');
        var genreSelect = doc.getElementById('search-genre');
        var yearInput = doc.getElementById('search-year');
        var directorInput = doc.getElementById('search-director');
        var sortSelect = doc.getElementById('catalog-sort') || doc.getElementById('search-sort');
        var clearBtn = doc.getElementById('clear-filters-btn');
        var emptyClearBtn = doc.getElementById('empty-clear-btn');
        var resultCountEl = doc.getElementById('movies-result-count');
        var statsTagEl = doc.getElementById('catalog-stats-tag');
        var pillsBar = doc.getElementById('filter-pills-bar');
        var activeQueryBar = doc.getElementById('active-query-bar');
        var queryChipsList = doc.getElementById('query-chips-list');
        var grid = doc.getElementById('movies-grid');
        var emptyState = doc.getElementById('movies-empty-state');
        var emptyTitle = doc.getElementById('empty-state-title');
        var emptyMessage = doc.getElementById('empty-state-message');

        if (yearInput && root.movieReviewUtils && typeof root.movieReviewUtils.nextYear === 'function') {
            yearInput.max = root.movieReviewUtils.nextYear().slice(0, 4);
        }

        function syncGenreOptions() {
            if (!genreSelect) {
                return;
            }
            var existingValues = new Set();
            Array.prototype.forEach.call(genreSelect.options, function (opt) {
                existingValues.add(opt.value.trim().toLowerCase());
            });

            root.movieReviewStorage.getAll('movies').forEach(function (movie) {
                splitGenres(movie && movie.genre).forEach(function (genreName) {
                    var key = genreName.toLowerCase();
                    if (!existingValues.has(key)) {
                        existingValues.add(key);
                        var option = doc.createElement('option');
                        option.value = genreName;
                        option.textContent = genreName;
                        genreSelect.appendChild(option);
                    }
                });
            });
        }

        function getFilterValues() {
            return {
                id: idInput ? idInput.value.trim() : '',
                title: titleInput ? titleInput.value.trim() : '',
                genre: genreSelect ? genreSelect.value.trim() : '',
                year: yearInput ? yearInput.value.trim() : '',
                director: directorInput ? directorInput.value.trim() : '',
                sort: sortSelect ? sortSelect.value : 'rating-desc'
            };
        }

        function hasActiveFilters(filters) {
            return Boolean(filters.id || filters.title || filters.genre || filters.year || filters.director);
        }

        function updateActivePills(activeGenre) {
            if (!pillsBar) {
                return;
            }
            var pills = pillsBar.querySelectorAll('.filter-pill');
            var normalizedActive = activeGenre.toLowerCase();
            pills.forEach(function (pill) {
                var pillGenre = (pill.getAttribute('data-genre') || '').toLowerCase();
                if (pillGenre === normalizedActive) {
                    pill.classList.add('active');
                } else {
                    pill.classList.remove('active');
                }
            });
        }

        function renderActiveChips(filters) {
            if (!activeQueryBar || !queryChipsList) {
                return;
            }

            queryChipsList.innerHTML = '';
            var label = doc.createElement('span');
            label.className = 'query-chips-title';
            label.textContent = 'Active Filters:';
            queryChipsList.appendChild(label);

            var activeEntries = [
                { key: 'id', label: 'ID', value: filters.id, clear: function () { if (idInput) idInput.value = ''; } },
                { key: 'title', label: 'Title', value: filters.title, clear: function () { if (titleInput) titleInput.value = ''; } },
                { key: 'genre', label: 'Genre', value: filters.genre, clear: function () { if (genreSelect) genreSelect.value = ''; } },
                { key: 'year', label: 'Year', value: filters.year, clear: function () { if (yearInput) yearInput.value = ''; } },
                { key: 'director', label: 'Director', value: filters.director, clear: function () { if (directorInput) directorInput.value = ''; } }
            ].filter(function (item) { return item.value !== ''; });

            if (activeEntries.length === 0) {
                var noneChip = doc.createElement('span');
                noneChip.className = 'query-chip';
                noneChip.textContent = 'Showing All Movies';
                queryChipsList.appendChild(noneChip);
                return;
            }

            activeEntries.forEach(function (entry) {
                var chip = doc.createElement('span');
                chip.className = 'query-chip';
                chip.appendChild(doc.createTextNode(entry.label + ': ' + entry.value + ' '));

                var removeBtn = doc.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'remove-x';
                removeBtn.setAttribute('aria-label', 'Remove ' + entry.label + ' filter');
                removeBtn.textContent = '✕';
                removeBtn.addEventListener('click', function () {
                    entry.clear();
                    applyAndRender();
                });

                chip.appendChild(removeBtn);
                queryChipsList.appendChild(chip);
            });
        }

        function sortEntries(entries, sortBy) {
            return entries.slice().sort(function (a, b) {
                if (sortBy === 'year-desc') {
                    return Number(b.movie.releaseYear || 0) - Number(a.movie.releaseYear || 0);
                }
                if (sortBy === 'year-asc') {
                    return Number(a.movie.releaseYear || 0) - Number(b.movie.releaseYear || 0);
                }
                if (sortBy === 'title-asc') {
                    return String(a.movie.title || '').localeCompare(String(b.movie.title || ''));
                }
                if (a.avgRating === null && b.avgRating === null) {
                    return Number(a.movie.id) - Number(b.movie.id);
                }
                if (a.avgRating === null) {
                    return 1;
                }
                if (b.avgRating === null) {
                    return -1;
                }
                if (b.avgRating !== a.avgRating) {
                    return b.avgRating - a.avgRating;
                }
                return Number(a.movie.id) - Number(b.movie.id);
            });
        }

        function syncUrl(filters) {
            if (!root.history || typeof root.history.replaceState !== 'function') {
                return;
            }
            var params = new URLSearchParams();
            if (filters.id) params.set('id', filters.id);
            if (filters.title) params.set('title', filters.title);
            if (filters.genre) params.set('genre', filters.genre);
            if (filters.year) params.set('year', filters.year);
            if (filters.director) params.set('director', filters.director);
            if (filters.sort && filters.sort !== 'rating-desc') params.set('sort', filters.sort);

            var query = params.toString();
            var nextUrl = root.location.pathname + (query ? '?' + query : '');
            root.history.replaceState(null, '', nextUrl);
        }

        function applyAndRender() {
            var filters = getFilterValues();
            var totalMovies = root.movieReviewStorage.getAll('movies').length;

            var matchedMovies = root.movieReviewStorage.find('movies', function (movie) {
                if (!movie) {
                    return false;
                }

                if (filters.id !== '') {
                    if (!/^\d+$/.test(filters.id) || Number(movie.id) !== Number(filters.id)) {
                        return false;
                    }
                }

                if (filters.title !== '') {
                    var movieTitle = String(movie.title || '').toLowerCase();
                    if (movieTitle.indexOf(filters.title.toLowerCase()) === -1) {
                        return false;
                    }
                }

                if (filters.genre !== '') {
                    var targetGenre = filters.genre.toLowerCase();
                    var movieGenres = splitGenres(movie.genre).map(function (g) {
                        return g.toLowerCase();
                    });
                    if (movieGenres.indexOf(targetGenre) === -1) {
                        return false;
                    }
                }

                if (filters.year !== '') {
                    if (!/^\d+$/.test(filters.year) || Number(movie.releaseYear) !== Number(filters.year)) {
                        return false;
                    }
                }

                if (filters.director !== '') {
                    var movieDirector = String(movie.director || '').toLowerCase();
                    if (movieDirector.indexOf(filters.director.toLowerCase()) === -1) {
                        return false;
                    }
                }

                return true;
            });

            var enriched = matchedMovies.map(function (movie) {
                return {
                    movie: movie,
                    avgRating: root.getAverageRating(movie.id),
                    approvedCount: getApprovedCount(movie.id)
                };
            });

            var sorted = sortEntries(enriched, filters.sort);

            updateActivePills(filters.genre);
            renderActiveChips(filters);
            syncUrl(filters);

            if (statsTagEl) {
                statsTagEl.textContent = String(totalMovies) + (totalMovies === 1 ? ' Movie in Catalog' : ' Movies in Catalog');
            }

            if (resultCountEl) {
                resultCountEl.textContent = 'Showing ' + String(sorted.length) + ' of ' + String(totalMovies) +
                    (totalMovies === 1 ? ' movie' : ' movies');
            }

            grid.innerHTML = '';

            if (sorted.length === 0) {
                grid.hidden = true;
                if (emptyState) {
                    emptyState.hidden = false;
                    if (totalMovies === 0) {
                        if (emptyTitle) emptyTitle.textContent = 'No movies in the catalog yet';
                        if (emptyMessage) emptyMessage.textContent = 'Movies added by an administrator will appear here automatically.';
                        if (emptyClearBtn) emptyClearBtn.hidden = true;
                    } else {
                        if (emptyTitle) emptyTitle.textContent = 'No matching movies found';
                        if (emptyMessage) emptyMessage.textContent = 'Try adjusting or clearing your search filters to see more movies.';
                        if (emptyClearBtn) emptyClearBtn.hidden = !hasActiveFilters(filters);
                    }
                }
                return;
            }

            grid.hidden = false;
            if (emptyState) {
                emptyState.hidden = true;
            }

            sorted.forEach(function (entry) {
                grid.appendChild(createMovieCard(entry));
            });
        }

        function clearAllFilters() {
            if (idInput) idInput.value = '';
            if (titleInput) titleInput.value = '';
            if (genreSelect) genreSelect.value = '';
            if (yearInput) yearInput.value = '';
            if (directorInput) directorInput.value = '';
            if (sortSelect) sortSelect.value = 'rating-desc';
            applyAndRender();
        }

        function hydrateFromUrl() {
            var params = new URLSearchParams(root.location.search);
            if (idInput && params.has('id')) idInput.value = params.get('id');
            if (titleInput && params.has('title')) titleInput.value = params.get('title');
            if (genreSelect && params.has('genre')) genreSelect.value = params.get('genre');
            if (yearInput && params.has('year')) yearInput.value = params.get('year');
            if (directorInput && params.has('director')) directorInput.value = params.get('director');
            if (sortSelect && params.has('sort')) sortSelect.value = params.get('sort');
        }

        syncGenreOptions();
        hydrateFromUrl();

        if (form) {
            form.addEventListener('submit', function (event) {
                event.preventDefault();
                applyAndRender();
            });
        }

        [idInput, titleInput, yearInput, directorInput].forEach(function (input) {
            if (input) {
                input.addEventListener('input', applyAndRender);
            }
        });

        [genreSelect, sortSelect].forEach(function (select) {
            if (select) {
                select.addEventListener('change', applyAndRender);
            }
        });

        if (clearBtn) {
            clearBtn.addEventListener('click', clearAllFilters);
        }

        if (emptyClearBtn) {
            emptyClearBtn.addEventListener('click', clearAllFilters);
        }

        if (pillsBar) {
            pillsBar.addEventListener('click', function (event) {
                var pill = event.target.closest('.filter-pill');
                if (!pill) {
                    return;
                }
                event.preventDefault();
                if (genreSelect) {
                    genreSelect.value = pill.getAttribute('data-genre') || '';
                }
                applyAndRender();
            });
        }

        applyAndRender();
    }

    if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this));
