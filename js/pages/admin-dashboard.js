/* ==========================================================================
   CineReview — Admin Dashboard Controller
   Renders live KPI summary counts and recent activity from storage.js.
   ========================================================================== */

import storage from '../storage.js';
import { requireRole } from '../sessions.js';
import '../navbar.js';

const authorized = requireRole(['admin', 'super_admin']);

if (authorized) {
    initAdminDashboard();
}

function initAdminDashboard() {
    const pageContent = document.getElementById('page-content');
    if (pageContent) {
        pageContent.hidden = false;
    }

    const movies = storage.getAll('movies');
    const reviews = storage.getAll('reviews');
    const users = storage.getAll('users');

    const pendingCount = reviews.filter((r) => String(r.status || '').toLowerCase() === 'pending').length;
    const approvedCount = reviews.filter((r) => String(r.status || '').toLowerCase() === 'approved').length;
    const rejectedCount = reviews.filter((r) => String(r.status || '').toLowerCase() === 'rejected').length;
    const adminCount = users.filter((u) => u.role === 'admin' || u.role === 'superAdmin' || u.role === 'super_admin').length;

    setText('kpi-movies', movies.length);
    setText('kpi-reviews', reviews.length);
    setText('kpi-pending', pendingCount);
    setText('kpi-users', users.length);

    setText('kpi-movies-sub', `${new Set(movies.map((m) => m.genre).filter(Boolean)).size} genres in catalog`);
    setText('kpi-reviews-sub', `${approvedCount} approved, ${rejectedCount} rejected`);
    setText('kpi-pending-sub', pendingCount > 0 ? 'Action required in Manage Reviews' : 'All reviews moderated');
    setText('kpi-users-sub', `${adminCount} admin account(s)`);

    renderRecentActivity(movies, reviews, users);
}

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = String(value);
}

function renderRecentActivity(movies, reviews, users) {
    const logList = document.getElementById('activity-log-list');
    if (!logList) return;

    logList.replaceChildren();

    const entries = [];

    for (const review of reviews.slice(-4).reverse()) {
        const movie = movies.find((m) => Number(m.id) === Number(review.movieId));
        const user = users.find((u) => Number(u.id) === Number(review.userId));
        const status = String(review.status || 'Pending');
        entries.push({
            dotClass: status === 'Approved' ? 'adm-log-dot--success' : status === 'Rejected' ? 'adm-log-dot--danger' : 'adm-log-dot--warning',
            time: review.reviewDate || 'Recent',
            text: `${user ? user.username : 'User'} review #${review.id} on "${movie ? movie.title : `Movie #${review.movieId}`}" (${review.rating}/5)`,
            tag: status,
            tagClass: status === 'Rejected' ? 'adm-log-tag--reject' : 'adm-log-tag--review'
        });
    }

    for (const movie of movies.slice(-3).reverse()) {
        entries.push({
            dotClass: 'adm-log-dot--info',
            time: `ID #${movie.id}`,
            text: `Movie "${movie.title}" (${movie.releaseYear}) in ${movie.genre}`,
            tag: 'Catalog Entry',
            tagClass: 'adm-log-tag--movie'
        });
    }

    if (entries.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'adm-hint';
        empty.textContent = 'No movies or reviews recorded in storage yet.';
        logList.appendChild(empty);
        return;
    }

    for (const item of entries.slice(0, 6)) {
        const row = document.createElement('div');
        row.className = 'adm-log-entry';

        const dot = document.createElement('span');
        dot.className = `adm-log-dot ${item.dotClass}`;

        const time = document.createElement('time');
        time.className = 'adm-log-time';
        time.textContent = item.time;

        const content = document.createElement('div');
        content.className = 'adm-log-content';
        content.textContent = item.text;

        const tag = document.createElement('span');
        tag.className = `adm-log-tag ${item.tagClass}`;
        tag.textContent = item.tag;

        row.append(dot, time, content, tag);
        logList.appendChild(row);
    }
}
