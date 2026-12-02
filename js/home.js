/* ==========================================================================
   CineReview — Home Page Dynamic Catalog Renderer
   Renders movies from storage.js so index.html has zero static movie samples
   and links every card to pages/user/movie-detail.html?id=<id>.
   ========================================================================== */

import storage from './storage.js';
import { getAverageRating } from './ratings.js';
import './navbar.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const GENRE_STYLES = {
    action: { tagClass: 'genre-action', start: '#141c2b', end: '#05070a', accent: '#e58d47' },
    'sci-fi': { tagClass: 'genre-scifi', start: '#081426', end: '#060d17', accent: '#38bdf8' },
    drama: { tagClass: 'genre-drama', start: '#1f1218', end: '#090608', accent: '#f472b6' },
    crime: { tagClass: 'genre-crime', start: '#221512', end: '#090505', accent: '#ef4444' },
    animation: { tagClass: 'genre-animation', start: '#13241c', end: '#050c08', accent: '#34d399' },
    thriller: { tagClass: 'genre-thriller', start: '#022c22', end: '#021c16', accent: '#6ee7b7' },
    comedy: { tagClass: 'genre-comedy', start: '#2b1626', end: '#11080f', accent: '#f472b6' },
    adventure: { tagClass: 'genre-adventure', start: '#13241c', end: '#050c08', accent: '#34d399' },
    horror: { tagClass: 'genre-crime', start: '#220b0b', end: '#080303', accent: '#f87171' },
    music: { tagClass: 'genre-drama', start: '#1e1b4b', end: '#0f172a', accent: '#a78bfa' }
};

function getGenreStyle(genre) {
    const key = String(genre || '').trim().toLowerCase();
    return GENRE_STYLES[key] || { tagClass: 'genre-drama', start: '#18181b', end: '#09090b', accent: '#e58d47' };
}

function createSvgElement(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, val] of Object.entries(attrs || {})) {
        el.setAttribute(key, String(val));
    }
    return el;
}

function buildPosterSvg(movie) {
    const style = getGenreStyle(movie.genre);
    const gradId = `home-poster-${movie.id}`;
    const svg = createSvgElement('svg', {
        viewBox: '0 0 300 450',
        width: '100%',
        height: '100%',
        role: 'img',
        'aria-label': `${movie.title} poster`
    });

    const defs = createSvgElement('defs');
    const grad = createSvgElement('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    grad.appendChild(createSvgElement('stop', { offset: '0%', 'stop-color': style.start }));
    grad.appendChild(createSvgElement('stop', { offset: '100%', 'stop-color': style.end }));
    defs.appendChild(grad);
    svg.appendChild(defs);

    svg.appendChild(createSvgElement('rect', { width: '300', height: '450', fill: `url(#${gradId})` }));
    svg.appendChild(createSvgElement('circle', { cx: '150', cy: '190', r: '78', fill: style.accent, opacity: '0.16' }));
    svg.appendChild(createSvgElement('circle', { cx: '150', cy: '190', r: '46', fill: 'none', stroke: style.accent, 'stroke-width': '2', opacity: '0.65' }));

    const dirText = createSvgElement('text', {
        x: '150', y: '68', 'text-anchor': 'middle', fill: '#cbd5e1',
        'font-size': '11', 'letter-spacing': '2.5', 'font-family': "'Segoe UI', sans-serif"
    });
    dirText.textContent = String(movie.director || '').toUpperCase().slice(0, 26);

    const titleText = createSvgElement('text', {
        x: '150', y: '388', 'text-anchor': 'middle', fill: '#ffffff',
        'font-size': '18', 'font-weight': '800', 'letter-spacing': '1.5', 'font-family': "'Segoe UI', sans-serif"
    });
    titleText.textContent = String(movie.title || '').toUpperCase().slice(0, 22);

    const genreText = createSvgElement('text', {
        x: '150', y: '416', 'text-anchor': 'middle', fill: style.accent,
        'font-size': '11', 'font-weight': '700', 'letter-spacing': '3', 'font-family': "'Segoe UI', sans-serif"
    });
    genreText.textContent = `${String(movie.genre || '').toUpperCase()} • ${movie.releaseYear}`;

    svg.append(dirText, titleText, genreText);
    return svg;
}

function getApprovedCount(movieId) {
    return storage.find('reviews', (r) => Number(r.movieId) === Number(movieId) && String(r.status || '').toLowerCase() === 'approved').length;
}

function createMovieCard(movie) {
    const detailUrl = `pages/user/movie-detail.html?id=${encodeURIComponent(movie.id)}`;
    const style = getGenreStyle(movie.genre);
    const avg = getAverageRating(movie.id);
    const count = getApprovedCount(movie.id);

    const article = document.createElement('article');
    article.className = 'catalog-card';

    const posterWrap = document.createElement('div');
    posterWrap.className = 'card-poster-wrapper';

    const idBadge = document.createElement('span');
    idBadge.className = 'poster-badge-id';
    idBadge.textContent = `ID: ${movie.id}`;

    const yearBadge = document.createElement('span');
    yearBadge.className = 'poster-badge-year';
    yearBadge.textContent = String(movie.releaseYear);

    const posterLink = document.createElement('a');
    posterLink.href = detailUrl;
    posterLink.setAttribute('aria-label', `View ${movie.title} details`);
    posterLink.appendChild(buildPosterSvg(movie));

    posterWrap.append(idBadge, yearBadge, posterLink);

    const content = document.createElement('div');
    content.className = 'card-content';

    const h3 = document.createElement('h3');
    h3.className = 'card-title';
    const titleLink = document.createElement('a');
    titleLink.href = detailUrl;
    titleLink.textContent = movie.title;
    h3.appendChild(titleLink);

    const directorP = document.createElement('p');
    directorP.className = 'card-director';
    directorP.textContent = 'Director: ';
    const dirStrong = document.createElement('strong');
    dirStrong.textContent = movie.director;
    directorP.appendChild(dirStrong);

    const badgesRow = document.createElement('div');
    badgesRow.className = 'genre-badges-row';
    const genreTag = document.createElement('span');
    genreTag.className = `genre-tag ${style.tagClass}`;
    genreTag.textContent = movie.genre;
    badgesRow.appendChild(genreTag);

    const ratingRow = document.createElement('div');
    ratingRow.className = 'card-rating-row';

    const starScore = document.createElement('div');
    starScore.className = 'star-score';
    const starIcon = document.createElement('span');
    starIcon.className = 'stars-visual';
    starIcon.textContent = '★';
    const scoreText = document.createElement('span');
    scoreText.textContent = avg !== null ? `${avg.toFixed(1)} / 5.0` : 'No ratings yet';
    starScore.append(starIcon, scoreText);

    const tally = document.createElement('span');
    tally.className = 'review-tally';
    tally.textContent = `${count} ${count === 1 ? 'review' : 'reviews'}`;

    ratingRow.append(starScore, tally);

    const actionBtn = document.createElement('a');
    actionBtn.href = detailUrl;
    actionBtn.className = 'card-action-btn';
    actionBtn.textContent = 'View Movie & Reviews →';

    content.append(h3, directorP, badgesRow, ratingRow, actionBtn);
    article.append(posterWrap, content);
    return article;
}

function renderHomeCatalog() {
    const grid = document.getElementById('home-catalog-grid');
    const emptyState = document.getElementById('home-empty-state');
    const countLabel = document.getElementById('home-catalog-count');
    if (!grid) return;

    const movies = storage.getAll('movies');
    if (countLabel) {
        countLabel.textContent = `View Full Catalog (${movies.length} ${movies.length === 1 ? 'Title' : 'Titles'})`;
    }

    grid.replaceChildren();

    if (movies.length === 0) {
        grid.hidden = true;
        if (emptyState) emptyState.hidden = false;
        return;
    }

    grid.hidden = false;
    if (emptyState) emptyState.hidden = true;

    const featured = movies.slice(0, 8);
    for (const movie of featured) {
        grid.appendChild(createMovieCard(movie));
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderHomeCatalog, { once: true });
} else {
    renderHomeCatalog();
}
