/*
 * review-render.js  --  MEMBER 3: tiny DOM helpers shared by my review pages.
 * Everything is built with createElement + textContent (never innerHTML),
 * so review text typed by users can never inject HTML or scripts.
 */
import storage from './storage.js';
import { showMessage, formatDate } from './utils.js';

// el('p', 'some-class', 'text')  ->  <p class="some-class">text</p>
export function el(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

// Removes every child of an element (used before re-drawing a list).
export function clear(element) {
    while (element.firstChild) element.removeChild(element.firstChild);
}

// <span class="stars">★★★☆☆</span> with an accessible label.
export function makeStars(rating) {
    const wrapper = el('span', 'stars');
    wrapper.setAttribute('role', 'img');
    wrapper.setAttribute('aria-label', rating + ' out of 5 stars');
    wrapper.appendChild(el('span', 'stars__filled', '★'.repeat(rating)));
    wrapper.appendChild(document.createTextNode('☆'.repeat(5 - rating)));
    return wrapper;
}

// <span class="badge badge--pending">Pending</span>
export function makeBadge(status) {
    return el('span', 'badge badge--' + String(status).toLowerCase(), status);
}

// Relative link to the movie details page. Pages live in pages/user/ and
// pages/admin/, so this builds an address that works from both.
export function movieDetailsUrl(movieId) {
    return new URL('../pages/user/movie-detail.html?id=' + movieId, import.meta.url).href;
}

// Reviews only store ids. These look up the readable names.
export function lookupMovie(movieId) {
    return storage.getById('movies', Number(movieId)); // null if the movie no longer exists
}

export function lookupUsername(userId) {
    const user = storage.getById('users', Number(userId));
    return user ? user.username : '(deleted user)';
}

// "Thriller • 2019 • Directed by Bong Joon-ho"
export function movieMeta(movie) {
    if (!movie) return '';
    return movie.genre + ' • ' + movie.releaseYear + ' • Directed by ' + movie.director;
}

// Member 1's showMessage() fills and colours the box but does not un-hide it and
// does not accept an empty text. This wrapper adds both: text '' hides the box.
export function showNotice(element, text, type) {
    if (!text) {
        element.hidden = true;
        return;
    }
    showMessage(element, text, type); // type: 'success' | 'danger' | 'info'
    element.hidden = false;
}

// formatDate() from utils.js throws on a bad date; show the raw text instead of crashing.
export function safeDate(value) {
    try {
        return formatDate(value);
    } catch (error) {
        return String(value);
    }
}
